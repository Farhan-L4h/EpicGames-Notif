import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const endpoint = process.env.BRAVE_CDP_URL || 'http://127.0.0.1:9222';
const output = resolve(process.argv[2] || 'storageState.json');
let browser;

try {
  browser = await chromium.connectOverCDP(endpoint, { timeout: 5000 });
  const contexts = browser.contexts();
  if (!contexts.length) throw new Error('No Brave browser context is available.');
  const context = contexts[0];
  const epicHosts = new Set();
  for (const page of context.pages()) {
    try {
      const host = new URL(page.url()).hostname;
      if (host === 'epicgames.com' || host.endsWith('.epicgames.com')) epicHosts.add(host);
    } catch { /* Ignore blank or internal browser tabs. */ }
  }
  if (!epicHosts.size) throw new Error('Open an Epic Games Store tab in Brave, then run this command again.');

  const snapshot = await context.storageState();
  const state = {
    cookies: snapshot.cookies.filter(cookie => {
      const domain = cookie.domain.replace(/^\./, '');
      return domain === 'epicgames.com' || domain.endsWith('.epicgames.com');
    }),
    origins: snapshot.origins.filter(origin => {
      const host = new URL(origin.origin).hostname;
      return host === 'epicgames.com' || host.endsWith('.epicgames.com');
    }),
  };
  if (!state.cookies.length) throw new Error('No Epic session cookies found in the connected Brave profile.');

  await writeFile(output, `${JSON.stringify(state, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  console.log(`Saved Epic-only Playwright state to ${output}. Keep it private like a password.`);
  console.log(`Included ${state.cookies.length} Epic cookies. Cookie values were not printed.`);
} catch (error) {
  console.error(`Could not export the Brave session: ${error.message}`);
  console.error('Make sure Brave was started with --remote-debugging-port=9222 and the Epic tab is signed in.');
  process.exitCode = 1;
} finally {
  await browser?.close();
}
