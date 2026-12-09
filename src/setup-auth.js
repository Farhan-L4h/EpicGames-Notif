import { chromium } from 'playwright';
import { resolve } from 'node:path';

const output = resolve(process.argv[2] || 'storageState.json');
const browser = await chromium.launch({ headless: false });
const context = await browser.newContext();
const page = await context.newPage();
await page.goto('https://www.epicgames.com/id/login', { waitUntil: 'domcontentloaded' });
console.log('Sign in through Epic in the opened browser. Complete any 2FA/CAPTCHA yourself. Do not share credentials.');
console.log('After you reach the signed-in Epic Games Store page, return here and press Enter.');
await new Promise(resolve => process.stdin.once('data', resolve));
await context.storageState({ path: output });
console.log(`Saved browser session to ${output}. Treat this file like a password.`);
await browser.close();
