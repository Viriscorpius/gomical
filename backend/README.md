# GomiCal pairing backend

The Cloudflare Worker registers each installed iPhone in a private D1 database. GomiCal sends the Apple subscription, collection area ID and selected language. Each installation holds a random device token. The Worker stores its hash and uses it to authorize updates and removal. The delivery list is available only with a separate server token. The Worker sends morning alerts directly to Apple. GitHub Actions is available for manual tests.

## Deploy

1. Install [Wrangler](https://developers.cloudflare.com/workers/wrangler/install-and-update/) and sign in with `wrangler login`. The Worker and D1 fit the [Cloudflare Free plan](https://developers.cloudflare.com/workers/platform/pricing/) for personal use.
2. Run `wrangler d1 create gomical-alerts`. Set `database_id` in `backend/wrangler.jsonc` to the returned ID.
3. Run `wrangler d1 migrations apply gomical-alerts --remote --config backend/wrangler.jsonc` and `wrangler deploy --config backend/wrangler.jsonc`.
4. Generate a random 32-byte token as 64 lowercase hex characters. Save it as the Worker secret `DELIVERY_TOKEN` with `wrangler secret put DELIVERY_TOKEN --config backend/wrangler.jsonc`, and as the GitHub Actions secret `GOMICAL_DELIVERY_TOKEN`. Set the Worker secret `VAPID_PRIVATE_KEY` to the key that matches `src/push-key.json`. The GitHub test sender uses the same key as its `GOMICAL_VAPID_PRIVATE_KEY` secret.
5. Set the public Worker URL as the GitHub Actions repository variable `GOMICAL_ALERTS_API_URL`. Run **Deploy GomiCal to GitHub Pages**. Update the installed app, expand **iPhone collection alerts**, and tap **Enable notifications**. An existing browser subscription pairs automatically when the app opens online.
6. With one iPhone paired, run **Send iPhone collection alert** manually to send a test. Cloudflare checks for due pickups every five minutes from 5:00 through 6:55 am Japan time and records successful sends in D1.

Keep the delivery token in secrets. The public Worker URL can be used in `VITE_ALERTS_API_URL` for a local frontend build. Use the PWA origin as `APP_ORIGIN` on the Worker. The manual test sender looks up the paired phone in the backend when the repository variable is set and uses the earlier single-phone secret otherwise.
