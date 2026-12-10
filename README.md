# Epic Games Free Game Telegram Alerts

Checks Epic's public promotions feed and sends the active free base games, claim links, and offer end times to Telegram. It runs weekly in GitHub Actions and can also be started manually.

The workflow does not log in, claim games, or handle CAPTCHA/2FA. Open the Telegram claim link in Brave and claim the game yourself if Epic requests verification.

## GitHub setup

1. In the repository, open **Settings → Secrets and variables → Actions → New repository secret**.
2. Add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`. Start a chat with your bot first so it can message you.
3. In **Actions → Epic free game alerts → Run workflow**, choose `main` and start it once to confirm Telegram delivery. After that it runs Thursdays at 17:30 UTC. Scheduled runs can be delayed by GitHub; change the cron in `.github/workflows/free-game-alerts.yml` if desired.

`EPIC_STORAGE_STATE_B64` is no longer needed by this notification workflow. You may remove that old repository secret under **Settings → Secrets and variables → Actions**.

## Run locally

Requires Node.js 22+.

```sh
npm install
npm run notify:free-games
```

Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in your shell environment first. Optional `EPIC_LOCALE` and `EPIC_COUNTRY` default to `en-US` and `US`.

## Data source and limitations

Giveaway discovery uses Epic's public `freeGamesPromotions` feed. The feed is undocumented and may change. Storefront claim links take you to Epic; availability and claim completion depend on your account and region.

Epic support says weekly free games may require 2FA and that CAPTCHA can block claims. See [Epic's free games support](https://www.epicgames.com/help/c-32735058/c-EpicGamesStore_FreeGames/can-i-get-more-information-about-the-weekly-free-game-on-the-epic-games-store-a21954037?lang=en-US), [2FA support](https://www.epicgames.com/help/c-34254770/a10075388), and [CAPTCHA support](https://www.epicgames.com/help/c-32735058/c-37477814/a16967867).

## Security

- Keep Telegram bot token in GitHub Secrets or local environment variables. Never commit it.
- This project is independent and not affiliated with Epic Games.
