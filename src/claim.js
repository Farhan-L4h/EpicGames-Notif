import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { epicStorageState } from './epic-storage-state.js';

const log = (level, message, data = {}) => console.log(JSON.stringify({ time: new Date().toISOString(), level, message, ...data }));
const locale = process.env.EPIC_LOCALE || 'en-US';
const country = process.env.EPIC_COUNTRY || 'US';
const statePath = process.env.EPIC_STORAGE_STATE_PATH || 'storageState.json';
const base = 'https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions';
const humanCheck = /captcha|security challenge|verify you are human|two.factor|two factor authentication|enter.*security code|one more step|complete a security check|just a moment|checking your browser|cloudflare/i;

async function notify(message) {
  if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CHAT_ID) return;
  const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: message, disable_web_page_preview: true }),
  });
  if (!response.ok) throw new Error(`Telegram notification failed (HTTP ${response.status})`);
  log('info', 'Telegram notification sent');
}

function activeFreeOffers(payload) {
  const elements = payload?.data?.Catalog?.searchStore?.elements;
  if (!Array.isArray(elements)) throw new Error('Epic promotions response has an unexpected shape');
  const now = Date.now();
  return elements.filter(item => {
    if (item.offerType && item.offerType !== 'BASE_GAME') return false;
    const windows = item.promotions?.promotionalOffers?.flatMap(group => group.promotionalOffers || []) || [];
    return windows.some(p => p.discountSetting?.discountPercentage === 0 &&
      (!p.startDate || Date.parse(p.startDate) <= now) && (!p.endDate || Date.parse(p.endDate) > now));
  });
}

function gameUrl(item) {
  const slug = item.catalogNs?.mappings?.find(m => m.pageType === 'productHome')?.pageSlug ||
    item.offerMappings?.find(m => m.pageSlug)?.pageSlug;
  return slug ? `https://store.epicgames.com/${locale}/p/${encodeURIComponent(slug)}` :
    `https://store.epicgames.com/${locale}/free-games`;
}

async function claimOne(page, game) {
  const url = gameUrl(game);
  log('info', 'Opening free game', { title: game.title, url });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(2500);
  const body = (await page.locator('body').innerText().catch(() => '')).toLowerCase();
  if (humanCheck.test(body)) {
    throw new Error(`Epic requires manual CAPTCHA/2FA/security verification for ${game.title}`);
  }
  if (/sign in to your epic games account|log in to your epic games account/.test(body) || /\/id\/login/.test(page.url())) {
    throw new Error(`Epic session expired; sign in and refresh EPIC_STORAGE_STATE_B64 (${game.title})`);
  }
  const buttons = page.getByRole('button');
  const getButton = buttons.filter({ hasText: /^\s*(get|claim|obtain)\s*$/i }).first();
  const already = /in library|owned|you already own|thank you for your purchase/.test(body);
  if (already) return { status: 'already-owned', title: game.title };
  let cta = getButton;
  if (await cta.count() === 0) cta = page.getByRole('link', { name: /^\s*(get|claim|obtain)\s*$/i }).first();
  if (await cta.count() === 0) cta = page.getByText('Get', { exact: true }).first();
  if (await cta.count() === 0 || !await cta.isVisible())
    throw new Error(`Could not find a visible free-game Get control for ${game.title}`);
  await cta.click();
  await page.waitForTimeout(2500);
  const current = (await page.locator('body').innerText().catch(() => '')).toLowerCase();
  if (humanCheck.test(current))
    throw new Error(`Epic requires manual CAPTCHA/2FA/security verification for ${game.title}`);
  if (/place order|complete purchase|review order/.test(current)) {
    // Only continue when checkout clearly states the total is zero.
    const text = await page.locator('body').innerText();
    if (!/(total|amount due)[\s\S]{0,100}(\$0(?:\.00)?|€0(?:\.00)?|£0(?:\.00)?|0\.00\s?(USD|EUR|GBP))/i.test(text))
      throw new Error(`Checkout total was not verifiably zero; stopped before order submission (${game.title})`);
    const order = page.getByRole('button', { name: /place order|complete purchase|confirm order/i }).first();
    if (!await order.count()) throw new Error(`Checkout needs manual completion (${game.title})`);
    await order.click();
  }
  await page.waitForTimeout(3500);
  const result = (await page.locator('body').innerText().catch(() => '')).toLowerCase();
  if (humanCheck.test(result))
    throw new Error(`Epic requires manual CAPTCHA/2FA/security verification for ${game.title}`);
  if (/in library|owned|thank you for your purchase|order confirmation/.test(result)) return { status: 'claimed', title: game.title };
  throw new Error(`Claim outcome could not be confirmed for ${game.title}; check Epic order history`);
}

let browser;
try {
  const response = await fetch(`${base}?locale=${encodeURIComponent(locale)}&country=${encodeURIComponent(country)}&allowCountries=${encodeURIComponent(country)}`, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Epic promotion feed returned HTTP ${response.status}`);
  const games = activeFreeOffers(await response.json());
  log('info', 'Current free games loaded', { count: games.length, titles: games.map(g => g.title) });
  if (!games.length) { await notify('Epic Games Auto Claimer: no active free base games found.'); process.exit(0); }
  const savedState = JSON.parse(await readFile(statePath, 'utf8'));
  const storageState = epicStorageState(savedState);
  if (!storageState.cookies.length) throw new Error('No valid Epic cookies found in storage state; export the Brave session again.');
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ storageState, locale });
  const page = await context.newPage();
  const results = [];
  for (const game of games) results.push(await claimOne(page, game));
  const report = results.map(r => `${r.status}: ${r.title}`).join('\n');
  log('info', 'Run completed', { results });
  await notify(`Epic Games Auto Claimer completed:\n${report}`);
} catch (error) {
  log('error', error.message, { name: error.name });
  try { await notify(`Epic Games Auto Claimer needs attention:\n${error.message}\nOpen https://store.epicgames.com/${locale}/free-games and finish manually if Epic requests verification.`); }
  catch (notificationError) { log('error', 'Could not send Telegram alert', { message: notificationError.message }); }
  process.exitCode = 1;
} finally { await browser?.close(); }
