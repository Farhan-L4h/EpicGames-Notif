const locale = process.env.EPIC_LOCALE || 'en-US';
const country = process.env.EPIC_COUNTRY || 'US';
const endpoint = 'https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions';

async function sendTelegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) throw new Error('TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is missing.');
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`Telegram returned HTTP ${response.status}`);
}

function getActiveFreeGames(payload) {
  const elements = payload?.data?.Catalog?.searchStore?.elements;
  if (!Array.isArray(elements)) throw new Error('Epic promotions response has an unexpected shape.');
  const now = Date.now();
  const games = [];
  for (const item of elements) {
    if (item.offerType && item.offerType !== 'BASE_GAME') continue;
    const promos = item.promotions?.promotionalOffers?.flatMap(group => group.promotionalOffers || []) || [];
    const promo = promos.find(p => p.discountSetting?.discountPercentage === 0 &&
      (!p.startDate || Date.parse(p.startDate) <= now) && (!p.endDate || Date.parse(p.endDate) > now));
    if (!promo) continue;
    const slug = item.catalogNs?.mappings?.find(m => m.pageType === 'productHome')?.pageSlug ||
      item.offerMappings?.find(m => m.pageSlug)?.pageSlug;
    const url = slug ? `https://store.epicgames.com/${locale}/p/${encodeURIComponent(slug)}` :
      `https://store.epicgames.com/${locale}/free-games`;
    games.push({ title: item.title || 'Epic Games free game', url, endDate: promo.endDate });
  }
  return games;
}

try {
  const response = await fetch(`${endpoint}?locale=${encodeURIComponent(locale)}&country=${encodeURIComponent(country)}&allowCountries=${encodeURIComponent(country)}`, {
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Epic promotions feed returned HTTP ${response.status}`);
  const games = getActiveFreeGames(await response.json());
  const message = games.length
    ? `Epic Games free games:\n\n${games.map(game => `• ${game.title}\n  Claim: ${game.url}${game.endDate ? `\n  Offer ends: ${game.endDate}` : ''}`).join('\n\n')}`
    : `Epic Games Auto Claimer: no active free base games found for ${country}.`;
  await sendTelegram(message);
  console.log(JSON.stringify({ level: 'info', message: 'Telegram giveaway alert sent', count: games.length }));
} catch (error) {
  console.error(JSON.stringify({ level: 'error', message: error.message }));
  try { await sendTelegram(`Epic Games giveaway check failed: ${error.message}`); }
  catch (notifyError) { console.error(JSON.stringify({ level: 'error', message: 'Telegram failure alert could not be sent', detail: notifyError.message })); }
  process.exitCode = 1;
}
