# Ravu Admin Control Centre

Staff console built with **React 18 + TypeScript strict + Vite**, following the binding [brief](https://github.com/Ravu-Go/Ravu-API/blob/staging/docs/admin/BRIEF.md). Backend code and canonical OpenAPI stay in Ravu-API. This repository contains only the frontend.

The console provides authenticated Admin operations backed by the Ravu API. The component playground uses fictional examples.

## Local setup and tests

Use Node 24 and npm. Copy `.env.example` to `.env.local` and set the API origin to an authorised environment. For manual sign-in against a local API, permit the local frontend origin in that API's cookie, CORS and CSRF configuration. Create a named local operator via the API's documented staff bootstrap and enrol MFA. Browser test fixtures do not require a live login.

```sh
npm ci
npm run dev
```

| Frontend variable | Purpose |
| --- | --- |
| `VITE_APP_ENV` | Identifies the build environment. |
| `VITE_DEMO_MODE` | Controls demo mode. The current production build guard must be resolved before launch with demo mode disabled. |
| `VITE_API_BASE_URL` | API origin used by the console. |
| `STAGING_URL` | Optional Playwright base URL. When omitted, the suite starts the local dev server. |
| `RAVU_TEST_PORT` | Optional port for Playwright's local dev server. |
| `PRIVATE_VISUAL_REFERENCE_DIR` | Authorised private baseline directory for the separate visual suite. |

Vite variables are public build configuration. Keep credentials in the backend or deployment secret store.

The frontend has no database. From the API checkout, after configuring and migrating a disposable local database:

```sh
RAVU_ADMIN_DEMO_SEED=true php artisan db:seed --class=AdminDemoSeeder
```

The seed requires an explicit demo opt-in and creates fictional records. It grants no live staff access. See the [API setup](https://github.com/Ravu-Go/Ravu-API/blob/staging/README.md) and use an operator you bootstrap separately for manual login.

```sh
npm run lint
npm run typecheck
npm test
npm run verify:contract
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser suite uses fixtures for operational flows. A staging smoke test with a named MFA session verifies the deployed API separately.

## Design provenance and differences

The saved A01/A28 PNGs and the matching archived design scripts supplied the exact palette and geometry. Figma MCP returned its plan quota limit; no Figma AI was used. Native variable/component bindings remain unverified. Tokens live in `src/design/tokens.json`, are exported through `tokens.ts`, generate CSS variables and feed Tailwind. Original navigation SVG paths were extracted without executing the archive's file-writing scripts. The mobile menu and check/clock utility icons use simple SVG paths.

The native 1440×1042 PNG contains a 42px external frame label and a 1440×1000 application surface. The shell test crops that label and masks only the unimplemented operational content (x224/y176/w1216/h788). It compares navigation, topbar, title/subtitle and demo footer against the original PNG, never a screenshot regenerated from our app. Small text on pale backgrounds uses the documented accessible muted variant `#626E84` (4.80:1 on the page background), replacing `#69758B` there (4.34:1). The component playground occupies the masked area and is deliberately distinct from a feature screen.

Native screenshots remain private in Ravu-API. Public frontend CI checks interactions, accessibility and shell geometry. The separate `private-design-visual` merge gate requires the private API CI comparison of the pinned frontend commit against the original native PNG. Its artifacts stay private too. `scripts/prepare-visual-reference.mjs` accepts the private source path and refuses output inside this public checkout; it never regenerates a reference from the running app. `npm run test:visual:private` requires `PRIVATE_VISUAL_REFERENCE_DIR` and fails without the original baseline. The original icon sprite can be regenerated separately with `scripts/prepare-reference.mjs` from an authorised archive checkout.

## API contract

`src/api/generated/admin.ts` is generated with openapi-typescript from `openapi/admin.yaml` at the pinned API commit in `admin-contract.lock.json`. No duplicate handwritten API types exist. The private canonical YAML is not copied into this public frontend repository. After fetching that exact source with authorised GitHub access:

```sh
npm run generate:api -- /authorised/path/admin.yaml -o src/api/generated/admin.ts
node scripts/lock-contract.mjs /authorised/path/admin.yaml c75119ffce09db6bc28f3ac423eaab99bffe4676
npm run verify:contract
```

CI verifies the generated file hash against the lock; it does not independently fetch the private API repository. Contract updates require the API PR to merge first, followed by a new pinned source commit/hash and regenerated types here. A source-hash check cannot replace review of that authorised regeneration.

The frontend does not seed a database. Backend fictional seed commands and reports belong in Ravu-API. No real personal data, evidence, mobile-money PINs or card details belong in frontend fixtures.

## Staging workflow

Branch from current `staging` into `admin/phase-N-description`. Conventional commit, PR into staging, green quality/browser/secrets checks and the private native-design visual check, squash merge, verify the deployed staging commit and Playwright smoke, then delete the merged work branch. Preserve `main` and `staging`; production promotion requires explicit owner sign-off. The README-only initial main commit bootstrapped this originally empty repository; no app code was committed directly to main.

### Local CI

GitHub Actions and CircleCI workflows are defined in this repo. Check the status on the exact commit and run the corresponding local jobs before pushing. A missing or infrastructure-failed CI run does not establish a pass:

```bash
npm run ci:local                      # quality, e2e, secrets, container
bash scripts/ci-local.sh quality      # one job
npm run ci:install-hook               # once per checkout: run it before every push
```

The pre-push hook runs every job unless `RAVU_PREPUSH_CI` (or `git config ravu.prepushCi`) names some, for example `"quality e2e"`. `secrets` needs gitleaks and `container` needs Docker; without them the job is reported as skipped, never as passed.

Owner-selected hostname: **admin.ravultd.com**, serving staging. See [Dokploy settings](deploy/DOKPLOY.md). See the [operations runbook](https://github.com/Ravu-Go/Ravu-API/blob/staging/docs/admin/RUNBOOK.md) and [production release checklist](https://github.com/Ravu-Go/Ravu-API/blob/staging/docs/admin/RELEASE_CHECKLIST.md) for operating and release evidence.

Draft persistence is session-scoped and only accepts non-sensitive copy. Callers must scope draft keys to staff/session/record, clear them on sign-out/expiry, and re-fetch record versions on reconnect. No action is retried automatically. Confirmation retries retain their idempotency identity for unchanged input. The API enforces permissions and audits privileged writes.

## Staff login and branding update

The owner requested the Ravu logo, removal of “Demo workspace” and “Admin · Demo”, and a sign-in landing page before admin content. The existing company logo is reused unchanged from the API's public Swagger branding asset; it is not a Figma screenshot. The staging data notice remains required by the brief.

Unauthenticated visitors to any console route are redirected to `/login`, preserving only allowlisted internal destinations. The UI restores a session only from the canonical staff bootstrap endpoint. Sign-in uses Sanctum CSRF cookies and credentialed requests to the contracted staff login/MFA/logout endpoints. Passwords and MFA codes remain in form memory and are cleared after submission; no local-storage login flag, bearer-token fallback, fake credential acceptance or preview bypass exists. Expired sessions are removed and failed logout does not claim server-side success.

Staff cookie sessions, mandatory authenticator verification, email-verified password changes and critical-action reauthentication are implemented in the API. Generated types are pinned to the merged API revision recorded in `admin-contract.lock.json`. The API enforces role and object policies and audits privileged writes.

The original private native screenshot is retained. `tests/private/approved-differences.json` records the exact owner-approved branding/text regions excluded from the old A01 comparison; unchanged navigation and chrome remain compared. Logo visibility, removed labels and authenticated role display are asserted separately. Login desktop/mobile review captures and native design comparisons stay in private API CI. No new native login frame was supplied; the new page uses the established Inter/navy/blue tokens.

## Critical-action identity verification

Use `CriticalActionDialog` after the existing reason and explicit confirmation flow. Pass the canonical action, a localised action label and a context key containing record identity and the opened version. Permission loss, session expiry, cancellation and context changes block continuation. The callback receives action/expiry only; the server still enforces a single-use proof, object scope, version, audit and maker/checker. Do not automatically retry commands. Credential fields clear after submission.

The nonproduction `/playground/reauthentication` route previews only the shared form with fictional inputs. It makes no authentication or business request and cannot bypass normal staff login or enable a feature screen. Production critical actions use the real API wrapper, never the preview handler.
