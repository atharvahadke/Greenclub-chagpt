# Green Club · Mobile Fasting

A private student tracker for completed phone-off sessions. The frontend, fonts and icons ship together. Netlify Functions handle authentication and commit club data to GitHub. Production starts with empty student and session lists.

## Deploy from GitHub

1. Extract the ZIP. Upload the contents to the root of a **private GitHub repository**, including `netlify.toml`, `package.json`, `public`, `src`, `netlify` and all three `data` files. Keep the repository branch name handy.
2. In GitHub, create a **fine-grained personal access token**, select only the target repository and grant **Contents → Read and write**. The token owner needs permission to update the data branch. A branch rule requiring pull requests on every change will prevent direct commits. For such a repository, create a dedicated data branch from the initial source commit and set `GITHUB_BRANCH` to that branch.
3. In Netlify, import the GitHub repository as a project. Leave the base directory at the repository root. The included configuration runs `npm run build`, publishes `dist`, and deploys functions from `netlify/functions`. No local install is required.
4. Add the following environment variables in Netlify with **Functions** access in the production context. Use a password manager to generate the two authentication secrets. Keep production secrets out of untrusted deploy previews.
5. Deploy, then open the HTTPS site. Choose **Sign in**, enter `admin` as the account ID, and use your `ADMIN_PASSWORD`.
6. Go to **Students → Register student**. Enter their phone details and create a unique passphrase. The new profile displays their generated student ID. Give that ID and passphrase to the student privately.
7. Have the student sign in and log their first completed session. After the success notification, verify the new commit on the configured branch and open the dashboard from another browser. The same session should appear there.

| Netlify variable | Value |
| --- | --- |
| `GITHUB_OWNER` | Account or organization that owns the repository |
| `GITHUB_REPO` | Repository name |
| `GITHUB_BRANCH` | Data branch, initially `main` |
| `GITHUB_TOKEN` | Fine-grained token for that repository |
| `ADMIN_PASSWORD` | Random administrator passphrase, minimum 12 characters |
| `SESSION_SECRET` | At least 32 characters of cryptographically random secret material |

`.env.example` contains placeholders. Configure the real values in Netlify. A frontend-only drag-and-drop deploy cannot run the API. The public build contains only `public` and `src`; the repository data, credentials and server code stay outside the publish directory.

## Using the tracker

- **Dashboard** shows group totals, estimated savings, weekly and monthly activity, student contributions and recent records. A dash means live data has not loaded. Zero represents a loaded total.
- **Mobile Fasting** opens a form with a student selector, independent start and end dates, notes and a calculation preview. Students can record their own sessions. An administrator can record for any member. Enter both times in India time.
- **Students** contains the directory, phone specifications, active streak, personal best, charts and individual records. Administrators register students, edit configurations, upload an optional photo or reset a passphrase.
- **Analytics** supports daily, weekly and monthly grouping, cumulative series, custom date ranges, a consistency heatmap and participant comparisons. Expand a graph for a full-window view. Hover, tap or focus a point for its value.
- **Leaderboard** ranks fasting time, estimated energy, session count, active days or longest interval. Ties share a rank. Dates use Asia/Kolkata. The weekly view is a rolling seven-day period.
- **History** supports search, date and student filters, sorting, record details, editing and confirmed deletion. Editing a time interval recalculates using its original phone and tariff snapshot.
- **Settings** lets administrators change the club name, default theme, tariff, efficiency, consumption and default calculation mode. The appearance button switches themes for the current visit.

For activity within a date range, the app splits overnight sessions at local midnight. Hours, energy and cost are allocated proportionally. Sessions touching a period count once in that period. A current streak can end today or yesterday. The consistency heatmap shows up to the last 91 days of the selected range.

## How savings are estimated

`data/settings.json` is the authoritative runtime configuration. The initial electricity rate is **₹5/kWh**, charging efficiency is **85%**, and assumed normal drain is **10%/h**. The frontend pre-connection defaults are in `src/config/defaults.js`. After deployment, use Settings to change the live values.

`src/utils/engine.js` supplies the calculation for both the preview and the server. Battery energy equals mAh × nominal volts ÷ 1000. Divide battery energy by charging efficiency to estimate wall energy per full cycle. The app displays measured average charging power when supplied, otherwise it divides full-cycle energy by full-charge hours. The charger’s rated wattage is a reference specification.

**Estimated actual savings** uses hours × max(0, normal drain − powered-off drain) ÷ 100 for the estimated avoided cycles. A missing normal drain uses the club assumption. A missing powered-off drain uses zero. Multiply avoided cycles by full-charge Wh for estimated Wh saved, divide by 1000 for kWh, then multiply by the recorded tariff for INR.

For a 5000 mAh phone at 3.85 V and 85% efficiency, three hours at 10%/h with zero powered-off drain corresponds to 0.3 cycles, about 6.7941 Wh and ₹0.03397 at ₹5/kWh. This estimates avoided normal use. Real charging demand depends on the phone and what the participant does after the session.

**Theoretical charging equivalent** divides fasting time by full-charge time to obtain theoretical cycles. The product with full-cycle Wh represents the energy equivalent of charging for that duration. Those records contribute fasting time and participation, while energy and money savings totals use only estimated-mode records.

## GitHub synchronization and access

- `data/studentdata.json` contains student profiles, phone configuration and salted scrypt password hashes. `data/switchoff.json` contains sessions, calculation inputs, rates and results. `data/settings.json` stores club settings.
- The browser holds club data and drafts in memory. A signed, Secure, HttpOnly, SameSite=Strict cookie authorizes an eight-hour session. Both reads and writes require login. Members can see club records. The server removes password hashes and salts from responses.
- `POST /api/club` permits specific club operations. The server chooses the path, validates the payload and enforces the account role. It checks request origin and content type. The function declares a Netlify limit of 90 requests per minute per IP and domain. A warm function instance additionally limits login attempts to eight per IP per minute.
- The backend fetches the latest file and blob SHA, validates the existing document, applies a single mutation, then sends a Base64 Contents API update. Supported transient failures retry up to four attempts with exponential backoff and jitter. Rate-limit responses ask the client to retry later. Unreadable data causes the operation to stop.
- The same commit records a unique request receipt. If the response is lost, retrying the unchanged form checks that receipt. A matching receipt confirms the earlier write without another commit. Conflicting edits to a record require reopening its latest version. Simultaneous sessions are rechecked for overlap after a SHA conflict.
- GitHub synchronization runs on open, successful write, manual refresh and return to the foreground. The sync indicator shows the last successful read. Data-only commit messages include `[skip ci]`. Database services and browser storage are unnecessary.
- Each SHA-protected write is atomic for one JSON file. Configuration and sessions occupy separate files. Each session records the exact inputs used by its server calculation.
- Rotating `SESSION_SECRET` invalidates all session cookies. Resetting an individual passphrase affects subsequent sign-ins. An already-issued session expires after eight hours. Keep the signing secret stable during retries.
- If GitHub rejects a write, check the token expiry, repository selection, branch rules, branch name and JSON validity. A user can retry an unchanged draft. Closing the page loses in-memory drafts.

## Build and verification

With Node.js 22 or later, run `npm test` and `npm run build`. The app has no runtime npm dependencies. To exercise the full function locally, configure a private test repository through a local `.env` and run Netlify Dev. For release verification use the deployed HTTPS URL.

The automated tests run against a simulated GitHub Contents API. They check the estimation modes, time validation, overnight reporting, authorization, SHA conflicts, interrupted responses, duplicate retries, corrupted data, rate limits, historical snapshots, stale edits and deletion retries. They make no live GitHub writes.

Icons are from Lucide. The heading font is Open Sans Condensed. Their license files are included in `public/licenses`.
