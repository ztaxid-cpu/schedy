# Podio Lite

A small workspace app: items with custom fields, tasks with due dates and repeats,
and a month/week/day call calendar. No framework, no bundler, no build step needed
to host it — plain HTML, CSS and JavaScript modules loaded with classic `<script>` tags.

## Pages (real URLs)

| URL | Page |
| --- | --- |
| `/` | All items across spaces |
| `/spaces/:name` | Items in one space, e.g. `/spaces/General` |
| `/tasks` | Tasks (Open / Completed) |
| `/calendar` | Month, week and day calendar |
| `/agenda` | Today's agenda |
| `/agenda/:date` | Agenda for one day, e.g. `/agenda/2026-12-01` |
| `/settings` | Settings, spaces, backup and restore |

Any other path shows the in-app "Page not found" view.

## Project structure

```
index.html            app shell: sidebar, view container, modal/toast hosts, script order
404.html              GitHub Pages fallback: forwards deep links to the shell
styles.css            all styles (unchanged look)
auth.css              styles for the account screens (additive)
.nojekyll             tells GitHub Pages to serve files as-is
src/
  core.js             ids, escaping, date/time helpers, constants
  store.js            state, localStorage persistence, migration, lookups
  router.js           History API routing, base detection, hash mode, ?/path restore
  ui.js               toast, undo toast, modal helpers
  view-state.js       per-page UI state (search, filters, calendar cursor)
  nav.js              sidebar navigation rendering + active link
  reminder.js         due-task banner and desktop notifications
  task-ops.js         task completion, repeats, drag-to-reschedule
  modals.js           item, task, log and field modals
  backup.js           JSON/CSV export and import
  actions.js          one delegated click/input/change/submit/drag/key handler
  supabase-config.js  generated public project URL + anon key (empty = local-only mode)
  backend.js          Supabase client and Edge Function caller
  auth.js             session restore, sign in/out, recovery, password change
  sync-supabase.js    per-user workspace sync + localStorage import
  main.js             route table, auth gate, render dispatch, boot
  views/
    items.js          items page
    tasks.js          tasks page
    calendar.js       calendar page (month/week/day)
    agenda.js         agenda page
    settings.js       settings page
    auth.js           sign in, register, recovery, administrator screens
    not-found.js      unknown-route page

supabase/
  config.toml         CLI config (JWT checks per function)
  migrations/         schema, RLS policies, triggers, rate-limit helper
  functions/          auth-register, auth-login, auth-recover-start,
                      auth-recover-finish, auth-change-password, admin-users
  functions/_shared/  CORS, crypto (PBKDF2), validation, rate limits, profiles
docs/AUTH.md          account architecture, setup, operations, security tests
scripts/configure.mjs writes src/supabase-config.js from .env.local

worker.js             optional hosted backend (Cloudflare Worker + D1 + Freebuff sign-in)
sync.js               optional: mirrors local data to the hosted backend
build.mjs             bundles the Worker and emits the single-file offline build
local-test.mjs        backend tests (bun local-test.mjs)
mock-server.mjs       local server that imitates the hosted backend
```

## Accounts (usernames, no email)

The live `index.html` account screens use Supabase Edge Functions for registration,
login and recovery. Users register with full name, username, password and password
confirmation; no email is requested. A recovery code is shown once after
registration and a replacement code is shown once after a successful password
reset. Passwords and recovery codes are not stored in browser localStorage.

Each signed-in account has a private workspace row in Supabase. The app keeps a
local working copy and syncs changes to that user's row, protected by row-level
security. Configure the public Supabase URL and publishable key with
`node scripts/configure.mjs`; keep `.env.local` and the service-role key private.

Full setup, operations and the security checklist: **[docs/AUTH.md](docs/AUTH.md)**.

## How routing works

- Every page is a view module that returns HTML; `main.js` maps the URL to a view,
  so each page has its own path and the back/forward buttons work.
- Navigation is intercepted for `a[data-route]` links and pushed with the History API,
  so pages change without a reload.
- The base folder is detected from the `/src/` script path, so the app works at
  `user.github.io/repo/` as well as at a domain root.
- GitHub Pages cannot rewrite URLs, so a direct hit on `/tasks` returns `404.html`.
  That page finds the site base, then redirects to `<base>?/tasks`; the router turns
  the query back into the clean URL with `history.replaceState`. Note that GitHub
  Pages still answers the first request with HTTP 404 (the page renders correctly).
- Opening a file straight from disk (`file://`) switches to `#/tasks` hash routing
  automatically, which is why the single-file build still works offline.

## Run locally

```bash
# any static server works; routing needs a server for clean URLs
python -m http.server 5178
# then open http://127.0.0.1:5178/
```

There is no build for the site itself. `bun build.mjs` only exists for the optional
hosted backend and the offline single-file build in `dist/`.

## Deploy to GitHub Pages

1. Create a repository and push the site files to the root of the `main` branch:
   `index.html`, `404.html`, `styles.css`, `src/`, `.nojekyll` (the backend files
   `worker.js`, `sync.js`, `build.mjs`, `local-test.mjs`, `mock-server.mjs`,
   `wrangler.jsonc`, `package.json`, `node_modules/` are not needed and can be
   git-ignored).
2. In the repository: **Settings → Pages → Build and deployment**.
3. Set **Source** to *Deploy from a branch*, **Branch** to `main` and the folder to
   `/ (root)`, then **Save**.
4. Wait for the deployment, then open `https://<user>.github.io/<repo>/`.
   `404.html` and `.nojekyll` must sit in the same folder as `index.html`.
5. Deep links (e.g. `https://<user>.github.io/<repo>/calendar`) work: the 404 page
   forwards the path and the app restores the clean URL. Refreshing any page does
   the same, so nothing 404s in the browser.
6. Custom domain: add it under **Settings → Pages → Custom domain**; no code change
   is needed because the base path is detected at runtime.

`.github/workflows` is not required — Pages serves the branch directly. If you
prefer Actions, publish the same root folder as the artifact.
