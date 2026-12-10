# Epic Games Free Games Auto Claimer

Checks Epic's current giveaway feed and uses Playwright to attempt to add active free base games to your library. It sends run results or manual-action alerts to Telegram and can run weekly in GitHub Actions.

**Claims are not guaranteed to be unattended.** Epic may expire the session or require CAPTCHA, 2FA, checkout/security verification, region eligibility, or other human action. The automation does not solve or bypass those checks; it stops and alerts you. Epic requires 2FA for claiming some free games and currently documents it as a requirement for weekly free games.

## How it works / endpoint research

- Discovery uses Epic's public `https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions` JSON feed with locale/country parameters. It filters active 100% promotion windows and base games. This is an **undocumented** storefront endpoint, not a supported claim API, and its response can change.
- Claiming uses the Epic Store product page and visible checkout UI. No private purchase endpoint or direct checkout request is called. Before submitting an order, the script requires checkout text to show a zero total. It never proceeds if the price is uncertain.
- Epic support says free games remain in your library once claimed, that weekly promotions rotate, and that 2FA is required to claim. See [Epic weekly free games support](https://www.epicgames.com/help/c-32735058/c-EpicGamesStore_FreeGames/can-i-get-more-information-about-the-weekly-free-game-on-the-epic-games-store-a21954037?lang=en-US), [Epic 2FA support](https://www.epicgames.com/help/c-34254770/a10075388), and [Epic CAPTCHA support](https://www.epicgames.com/help/c-32735058/c-37477814/a16967867).

## Local setup

Requires Node.js 22+.

```sh
npm install
npx playwright install chromium
npm run auth:setup
npm run claim
```

`auth:setup` opens a local browser. Sign in on Epic's own page and complete any CAPTCHA/2FA yourself. Once signed in, return to the terminal and press Enter. The resulting `storageState.json` is a bearer session credential: keep it private, never commit it, and revoke active sessions from Epic account settings if exposed. The repository ignores it by default.

### Use an Epic session already open in Brave

`npm run auth:brave` connects to a local Brave instance and writes only Epic-domain cookies and local storage to the Playwright `storageState.json` format. Cookie values are not printed, and cookies for other sites are excluded.

1. Fully exit Brave, including background processes.
2. Start Brave with its local DevTools port enabled. For a standard Windows install, run this in PowerShell (adjust the path if Brave is installed elsewhere):

   ```powershell
   & "$env:ProgramFiles\BraveSoftware\Brave-Browser\Application\brave.exe" --remote-debugging-port=9222
   ```

   Keep this port on your own computer. Do not expose it to your network. If Brave does not open with the port, use a dedicated Brave profile with remote debugging enabled, sign in to Epic there yourself, and use that profile.
3. Open or confirm the signed-in Epic Store tab, then run:

   ```sh
   npm run auth:brave
   ```

4. Encode the generated `storageState.json` and set `EPIC_STORAGE_STATE_B64` as described below.

This helper runs only on the same computer as Brave. GitHub-hosted Actions cannot control your local browser, and exporting a session does not clear or bypass Cloudflare challenges. If Epic challenges the Actions runner, finish the claim manually and refresh the saved session only after Epic login works normally.

## GitHub Actions setup

1. Create a **private** GitHub repository and push these project files. Keep `.gitignore` in place.
2. On a trusted local machine, run `npm install`, then create `storageState.json` with either `npm run auth:setup` or the Brave steps above. Refresh this session whenever Epic expires it.
3. Encode the exact JSON file as one Base64 line:

   - macOS/Linux: `base64 -w 0 storageState.json` (on macOS use `base64 < storageState.json | tr -d '\n'`)
   - PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path .\storageState.json)))`

4. In the repository, open **Settings → Secrets and variables → Actions → New repository secret**. Add:
   - `EPIC_STORAGE_STATE_B64`: the Base64 output above. GitHub Actions secrets have a 48 KB limit; if the serialized browser state exceeds it, this workflow approach cannot store it as one secret. Do not put the file in a public artifact or repository.
   - `TELEGRAM_BOT_TOKEN`: create a bot with Telegram's official BotFather and paste its token.
   - `TELEGRAM_CHAT_ID`: the destination chat ID. Start the bot / send it a message first. For a group, add the bot and use the group's chat ID.
5. In **Actions**, enable workflows. Use **Claim Epic free games → Run workflow** to try it once. Review the job log and Telegram result. The workflow is scheduled for Thursdays at 17:30 UTC; change the cron in `.github/workflows/claim.yml` if desired. GitHub scheduled runs are approximate and may be delayed; Actions schedules also run from the default branch.
6. To refresh the Epic session, rerun either local auth setup method, encode the newly generated state, and update `EPIC_STORAGE_STATE_B64` in repository secrets.

## Local notifications / configuration

For local runs set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in your shell environment. Optional `EPIC_LOCALE` and `EPIC_COUNTRY` default to `en-US` and `US`. Set these to the storefront region you use. Never commit `.env` or session state.

## Logs and failure behavior

The runner writes one JSON log entry per event to stdout, exits nonzero on claim uncertainty or errors, and sends Telegram an attention message when possible. It does not save screenshots, page content, cookies, or credentials to Actions artifacts. GitHub Actions retains logs according to repository settings; avoid enabling verbose Playwright tracing for account sessions.

If a run fails, follow the Telegram link to Epic's free games page and finish the claim manually. CAPTCHA and 2FA are human-only. A challenge may require updating the saved session after completing it locally. Claims should be checked in your Epic library/order history.

## Security

- Never commit passwords, bot tokens, or `storageState.json`.
- Anyone with the storage state may be able to use your signed-in Epic session. Restrict repository access, use GitHub Secrets, rotate Telegram tokens if leaked, and revoke Epic sessions after exposure.
- Use a private repository and review who can edit workflows: workflow code can read repository secrets.
- GitHub-hosted runners are temporary, but secrets are still exposed to the workflow process during execution.
- This project is independent and not affiliated with Epic Games. Storefront UI changes can require code updates.
