# GomiCal

React + TypeScript + Vite + Tailwind PWA for Japanese collection calendars. Daito coverage includes **all 57 rows of the official FY2026 household collection calendar**, mapped to 122 neighbourhood/chome/sector choices. Three additional address names without an explicit household-calendar row are selectable with an unverified warning. No house number is collected. Preferences and the last schedule are saved in IndexedDB.

## Install on iPhone, iPad, and Android with GitHub Pages

The hosted build includes offline caching, an Apple home-screen icon, installation help in English/Japanese, and an **Update & reload** button when a new version is ready. Each device saves its own address and preferences; these do not sync between devices.

The installed app shows a collection-day popup every time it opens or returns from the background between midnight and 10 am **Japan time**, even if it was dismissed earlier that morning. It uses the saved address and all scheduled categories, including categories hidden by calendar filters, and closes an open popup at 10 am. No reminder is shown on noncollection days or outside reviewed schedule coverage. This is an in-app reminder; it requires opening the app and works with its offline schedule.

When the [pairing backend](backend/README.md) is active, open **iPhone collection alerts**, tap **Enable notifications**, and allow notifications. The app registers the device and keeps its area and language in sync automatically.

If the backend URL is unset, use the original single-iPhone pairing:

1. Open GomiCal from the iPhone Home Screen, expand **iPhone collection alerts**, tap **Enable notifications**, and choose **Allow**.
2. Tap **Copy setup code** and **Open GitHub secret setup**. Sign in as the repository owner, create a repository secret named `GOMICAL_PHONE`, and paste the copied code as its value. If the secret already exists, edit it. The code contains the push subscription, collection area and language. Keep it in the repository secret.
3. With GomiCal closed, open [Send iPhone collection alert](https://github.com/Viriscorpius/gomical/actions/workflows/collection-alerts.yml) on GitHub and choose **Run workflow** to send a test. Leave **Badges** enabled in the iPhone's notification settings for GomiCal.

The scheduled workflow checks the current reviewed schedule at 06:05 Japan time. GitHub may delay the run; collection alerts expire at 10 am. The notification lists the day's collection types, and opening GomiCal clears the badge. If you change area or language, copy a new setup code and replace the secret. **Turn off alerts** unsubscribes the iPhone. You can also delete the secret to remove its setup code from GitHub.

1. Sign in at [GitHub](https://github.com/new) and create a **public** repository named `gomical`. Leave the README, license, and `.gitignore` options unchecked so the repository is empty.
2. In PowerShell, open this project folder. Replace `YOUR-USERNAME` below with your GitHub username, then run:

   ```powershell
   git add .
   git commit -m "Prepare GomiCal PWA and GitHub Pages"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/gomical.git
   git push -u origin main
   ```

   Sign in when Git asks. If `origin` already exists, use `git remote set-url origin https://github.com/YOUR-USERNAME/gomical.git` instead of `git remote add`. The project's ignore rules exclude local environment files, dependencies, and generated build files.
3. On the repository's GitHub page, open **Settings → Pages**. Under **Build and deployment → Source**, choose **GitHub Actions**. No starter workflow is needed: `.github/workflows/deploy-pages.yml` is included.
4. Open **Actions → Deploy GomiCal to GitHub Pages → Run workflow**, select `main`, and run it. This retries deployment if the first push ran before Pages was enabled. Wait for both build and deploy to turn green.
5. Open `https://YOUR-USERNAME.github.io/gomical/`. The exact URL also appears in **Settings → Pages** and the deployment job. The workflow automatically handles repository paths and custom domains.
6. On **iPhone or iPad**, open that URL in **Safari**, tap **Share → Add to Home Screen → Add**. If shown, leave **Open as Web App** enabled.
7. On **Android**, open that URL in **Chrome**, then select **Install app / Add to Home screen** from the browser menu, or use the app's **Install GomiCal** section.
8. Launch from the home-screen icon while online. Wait for **Ready offline**, select your address, then close and reopen in airplane mode to check offline operation. Official PDF links and live source requests still need internet. Browser storage can be removed by the OS or by clearing site data; reopen online if that happens.

Future pushes to `main` or `master` deploy automatically from the default branch. A successful official-source-check workflow also redeploys its latest snapshot, including commits made by the GitHub Actions bot. Reopen the app online and choose **Update & reload** when offered. The bundled schedule's existing fiscal-year coverage still applies offline.

For a local production check, use `npm run build` and `npm run preview`. To reproduce a repository subpath build in PowerShell:

```powershell
$env:PAGES_BASE_PATH = '/gomical/'
npm run build
npm run preview
```

Open the preview at `/gomical/`. Afterwards, run `Remove-Item Env:PAGES_BASE_PATH` and rebuild before generating the root-based standalone HTML copy.

References: [GitHub Pages setup](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages), [Apple home-screen web apps](https://support.apple.com/guide/iphone/bookmark-a-website-iph42ab2f3a7/ios).

## Use on this computer

**For normal use, open `GomiCal.html` in this project folder.** This is a regular HTML file, not a shortcut. Right-click it and choose **Open with** to select Chrome, Edge, Firefox, or another modern browser. This self-contained copy needs no server, terminal window, Node installation, or sign-in. It contains the reviewed schedule snapshot; rebuild it after updating the schedule. Browser storage availability depends on the browser's local-file privacy rules, and preferences are separate in each browser. PWA installation requires the hosted HTTPS version.

To refresh the standalone copy after source or schedule changes, run `npm run build` followed by `node scripts/make-standalone.mjs`. This refreshes `GomiCal.html` in the project folder without adding anything to the desktop.

The existing **Open GomiCal.bat** is an optional development launcher; it opens a console and runs the local development server. You do not need it to use the standalone HTML.

Requires Node.js 22.12+ (or Node 24 LTS), npm, and Python 3.12+ for the source checker.

```sh
npm ci
npm run dev
```

Open the printed local URL (normally http://localhost:5173). The bundled, reviewed Daito snapshot works without Supabase credentials. Use the address button to save the supported address; the category cards are filter buttons. Date ranges intersect the selected month. CSV exports the current selection, with provenance and verification method.

```sh
npm test
npm run build
npm run preview
python -m pip install -r scripts/requirements.txt
python -m unittest discover -s tests -v
python scripts/check_sources.py
```

The source checker exits 0 on validated content, 2 on a document needing review, and 1 on a fetch/parser/publish error. It writes `data/checks/latest.json` and extracted evidence keyed by SHA-256. Published data is retained after errors.

## Source integrity

Authoritative page: https://www.city.daito.lg.jp/soshiki/17/2163.html

Initial source: https://www.city.daito.lg.jp/uploaded/attachment/41928.pdf (fiscal year April 2026–March 2027). The page's update date is March 2, 2026; the PDF's independent publication date is unknown. The review pins the PDF's actual SHA-256, all 57 visible rows on PDF pages 2–3 (printed pages 1–2), and the fiscal-year limits. Off-page duplicate tables in the PDF are deliberately excluded. Initial review was performed during implementation, not by a municipal official.

The official source provides collection **rules** and year-end/year-start endpoints. Most individual dates are therefore **source-derived**, calculated from those rules. They are never stored as individually city-confirmed dates. Only explicitly printed boundary dates and January-only replacement dates have `verified` status. The UI discloses this distinction, and the CSV includes verification method. A checkmark means a source-based pickup, not an independent confirmation from the city. Weather-related cancellations can still occur; consult the official page.

For reference, the original 諸福3丁目 example retains these rules:

| Category           | Source rule                                                 | New Year boundaries                     |
| ------------------ | ----------------------------------------------------------- | --------------------------------------- |
| General            | Tuesday and Friday                                          | Last Dec 29, 2026; resumes Jan 5, 2027  |
| Plastic packaging  | Saturday                                                    | Last Dec 26, 2026; resumes Jan 9, 2027  |
| PET                | Second and fourth Wednesday                                 | Last Dec 23, 2026; resumes Jan 13, 2027 |
| Cans and glass     | Third Thursday                                              | No separate exception in this row       |
| Small non-burnable | Second Thursday in May, July, September, November, February | No separate exception in this row       |

The PDF explicitly says public holidays are included. No generic holiday calendar or third-party calendar is used. Neighbouring chome rules are not reused. Outside reviewed fiscal-year coverage, the UI shows unknown dates rather than claiming there is no collection. Source check time and rule review time are separate.

`data/reviewed-daito-citywide-2026.json` is the citywide review manifest: hash, exact row crops/cells, rules, explicit exceptions, and address mappings. `public/daito.json` stores actual dates compactly by source row plus exact address mappings. `public/schedule.json` remains a generated Morofuku 3 compatibility snapshot. `data/reviewed-daito-2026.json` retains the original single-area review for regression tests. No fictional collection data is shipped. Test fixtures use synthetic data only inside tests.

## Daito address coverage and explicit limits

The address selector covers numbered chome, unnumbered neighbourhoods and explicitly listed 大字 localities. 新田地区（東本町を除く） maps to the six named Shinden neighbourhoods in the city address references; 新田東本町 stays separate. 新町 requires the user to choose the east or west side of the shopping street. The app does not infer that boundary from house numbers. 大字北條 is accepted as a spelling alias for the calendar's 大字北条. Search accepts Japanese, full-width/kanji chome numbers, and the displayed Romanized names.

**三洋町・大字寺川・大字野崎 have no explicit row in this household calendar.** They are included as selectable unverified addresses with no generated dates and the Environment Office contact (072-870-9265). A separate business-waste notice is not used as a substitute. Do not interpret these warnings as proof that no collection service exists. This is complete coverage of the official calendar's listed rows, not a claim that an unlisted address has a verified schedule.

January cans exceptions are applied for all nine affected source rows: 曙町、明美の里町、北新町、龍間、谷川1・2丁目、平野屋新町、深野1～5丁目、緑が丘1・2丁目、南津の辺町. Small non-burnable dates occur only in May, July, September, November and February.

**Coverage remains April 1, 2026–March 31, 2027.** Future years are explicitly unknown until their official source is reviewed. A local HTML copy is a snapshot and does not check the city automatically. The daily GitHub job is included but needs a configured GitHub repository; Supabase publication needs credentials. These services are not activated merely by opening the HTML.

The citywide source review can be reproduced for the pinned PDF using `python scripts/review_daito_citywide.py`; the tool refuses unfamiliar bytes. It must not be used to automatically approve a changed PDF. Full source-row/date tests, UI interaction tests, and embedded PostgreSQL transaction/RLS tests are included. Tests and development require Node 22.12+ or Node 24; opening the standalone HTML requires no Node installation.

## Supabase setup

1. Create a Supabase project and apply `supabase/schema.sql` and optionally `supabase/seed-daito-addresses.sql` using the SQL editor. For an existing V1 database, apply `supabase/migrate-citywide.sql`, then `supabase/citywide-functions.sql`, then the address seed instead of rerunning the original schema.
2. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the project URL and public anon key. Restart Vite. Never place a service-role key in browser variables.
3. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the Python job's environment. Python does not automatically read `.env.local`.
4. Run `python scripts/check_sources.py --publish`. The job publishes in one database transaction and writes the offline JSON snapshot only after successful database publication.

The browser calls the read-only `get_published_schedule` RPC and caches the result in IndexedDB. If Supabase is unavailable it retains the last available schedule and displays a warning. RLS protects all tables; only service-role callers can execute `publish_schedule` or `publish_daito_schedules`. The citywide RPC registers exact addresses and publishes all supported schedules atomically; a bad area rolls back the entire batch. Unpublished versions are not browser-readable. Schema includes municipalities, exact collection areas, categories, official sources, versions, rules, actual dates and update history. Each actual date has its source, version, verification method, evidence and page number.

## Daily source check and review

Push this project to a GitHub repository and enable Actions. `.github/workflows/check-sources.yml` runs daily at **05:17 JST**, or manually. Configure the two Supabase secrets to publish there. Without secrets, validated snapshots are still committed to the repository. Deploy those commits to refresh the bundled web app. GitHub scheduling may be delayed and is not an exact-time service.

The adapter discovers every official PDF on the collection page, downloads it, computes its content hash, extracts the two schedule pages, and validates all 57 reviewed rows. It compares dates by exact address and category, so a change for one chome cannot silently affect another. It compares generated date sets with the published snapshot and records added/removed dates. Modified, newly linked, missing, conflicting, or unrecognized documents cause a failed workflow with a review report; they do not automatically become authoritative. GitHub workflow failure notifications are used; no email integration is configured.

To approve a changed source:

1. Inspect the workflow artifact, official page, and rendered PDF, including fiscal year, exact chome and New Year notices.
2. Update the review manifest's hash, source/version IDs, source URL, fiscal-year coverage, evidence, row anchors, rules and exceptions. Use a new source/version ID for new source bytes. Record the review time and notes accurately.
3. Run the tests, then `python scripts/check_sources.py --publish`.
4. Review the generated differences and commit the manifest and snapshot together.

This deliberately conservative V1 adapter does not autonomously interpret an unfamiliar municipal PDF. Human review is required for changed sources. Add adapters per municipality; preserve exact chome, locality, and shopping-street-sector mappings. Pending/failing check history and extracted evidence are retained in workflow artifacts; successful publication history is also stored in Supabase.

## Desktop and Android testing

Desktop: use the production preview, toggle languages and themes, change month, combine category/date filters, switch table/calendar, export a CSV, and reload to check persistence. Verify 諸福3丁目 October 2026 PET dates are the 14th and 28th, while 諸福4～8丁目 uses the 7th and 21st. Test 新町 east/west non-burnable differences, 御供田5丁目 versus 1～4丁目, 中垣内7丁目 versus 1～6丁目, and the January-only cans changes in 曙町 and 明美の里町. Verify the January 2027 New Year exclusions in the table. Keyboard-test controls and dialogs.

Android Chrome: on the same Wi-Fi, open the Network URL printed by Vite (`npm run dev` binds all interfaces). Allow the dev-server port through your own firewall if necessary. Test a narrow portrait screen, horizontal table scrolling, calendar scrolling, filters, Japanese labels and reload persistence. HTTP over a LAN supports the UI but not service workers or installation.

For actual installation/offline testing, deploy `dist/` to an **HTTPS** static host, or use Chrome USB debugging with port forwarding to access the desktop server as `localhost` on Android. Build first; PWA service workers are generated for production, not normal Vite dev mode. In Android Chrome, choose **Install app / Add to Home screen**, launch once online, then use airplane mode to check the cached shell, dates and saved preferences. Clear site storage/unregister the service worker when testing a fresh installation. Android hardware and live Supabase publication require verification in your environment.

## Project map

`src/AddressPicker.tsx`: Japanese/English neighbourhood, chome and sector selection with local address search. `src/data.ts`: compact source-row dates and exact address mapping. `src/model.ts`: date/filter/export logic. `src/storage.ts`: IndexedDB and Supabase access. `src/main.tsx`: dashboard. `src/styles.css`: responsive themes using Tailwind's Vite integration and component CSS. `scripts/daito.py`: municipality-specific materialization and validation. `scripts/check_sources.py`: discovery, extraction, audit and gated publication. `supabase/schema.sql`: normalized database and protected RPCs.
