# GomiCal pairing backend

The Cloudflare Worker registers each installed iPhone in a private D1 database. GomiCal sends the Apple subscription, collection area ID and selected language. Each installation holds a random device token. The Worker stores its hash and uses it to authorize updates and removal. The delivery list is available only with a separate server token. GitHub Actions keeps the existing push signing key and checks the latest reviewed schedule before sending.

## Deploy

1. Install [Wrangler](https://developers.cloudflare.com/workers/wrangler/install-and-update/) and sign in with `wrangler login`. The Worker and D1 fit the [Cloudflare Free plan](https://developers.cloudflare.com/workers/platform/pricing/) for personal use.
2. Run `wrangler d1 create gomical-alerts`. Set `database_id` in `backend/wrangler.jsonc` to the returned ID.
3. Run `wrangler d1 migrations apply gomical-alerts --remote --config backend/wrangler.jsonc` and `wrangler deploy --config backend/wrangler.jsonc`.
4. Generate a random 32-byte token as 64 lowercase hex characters. Save it as the Worker secret `DELIVERY_TOKEN` with `wrangler secret put DELIVERY_TOKEN --config backend/wrangler.jsonc`, and as the GitHub Actions secret `GOMICAL_DELIVERY_TOKEN`. The existing GitHub secret `GOMICAL_VAPID_PRIVATE_KEY` stays in GitHub.
5. Set the public Worker URL as the GitHub Actions repository variable `GOMICAL_ALERTS_API_URL`. Run **Deploy GomiCal to GitHub Pages**. Update the installed app, expand **iPhone collection alerts**, and tap **Enable notifications**. An existing browser subscription pairs automatically when the app opens online.
6. With one iPhone paired, run **Send iPhone collection alert** manually to send a test. The scheduled run checks for pickups around 6:05 am Japan time.

Keep the delivery token in secrets. The public worker URL can be used in `VITE_ALERTS_API_URL` for a local frontend build. Use the PWA origin as `APP_ORIGIN` on the Worker. The sender uses the dedicated backend when the repository variable is set and uses the earlier single-phone secret otherwise.
