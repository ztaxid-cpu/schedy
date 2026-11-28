# Accounts, recovery codes and private workspaces

Podio Lite signs people in with **username + password only**. No email address is
collected, required or verified. Supabase provides the database, password hashing
and row-level security; five small Edge Functions handle everything privileged.

Nothing here runs in the browser except the Supabase client and the calls to those
functions. `service_role` exists only inside the functions.

## Why a synthetic identifier

Supabase Auth identifies users by an email-shaped value. At registration each
account gets an internal one — `u_<random-uuid>@users.podio-lite.app` — with
`email_confirm: true`, so no mail is ever sent and no inbox is needed. It is stored
in `profiles.auth_email` (a column the browser cannot read), is never shown in the
UI, never returned by an API, and is never derived from the username, so it cannot
be guessed or enumerated.

Login works like this:

1. The browser posts `username` + `password` to `auth-login`.
2. The function rate-limits, looks the username up, resolves the internal
   identifier, and calls `signInWithPassword`.
3. It returns the real Supabase session. From that point the browser talks straight
   to Postgres with the user's JWT, so **RLS — not application code — enforces
   isolation**. There is one code path to audit, and no per-request proxy.

## Data model

| Table | Purpose | Client access |
| --- | --- | --- |
| `profiles` | username, full name, role, disabled, created_at, recovery hash/salt, internal identifier | select own row (safe columns only), update own `full_name` |
| `workspaces` | one JSON document per user: spaces, items with custom fields and logs, tasks, settings | `user_id = auth.uid()` for select/insert/update/delete |
| `auth_attempts` | fixed-window counters for rate limiting | none (service role only) |
| `recovery_tickets` | single-use, 15-minute password-reset tickets, SHA-256 hashed | none |
| `audit_log` | account, recovery and admin events | none |

Guards beyond RLS:

- `profiles` revokes table-wide privileges and grants only
  `(user_id, username, full_name, role, disabled, created_at, must_change_password)`
  for reading and `full_name` for writing, so `auth_email`, `recovery_hash` and
  `recovery_salt` are unreachable from the browser even with the anon key.
- A `before update` trigger rejects any client attempt to change `role`,
  `disabled`, `username`, `auth_email`, the recovery hash/salt or `user_id`.
  Only the service role may.
- Passwords are hashed by Supabase Auth (bcrypt). No table in this project stores
  a password.

## Edge Functions

| Function | Body | Returns |
| --- | --- | --- |
| `auth-register` | `fullName, username, password, passwordConfirm` | session, user, **recovery code (once)** |
| `auth-login` | `username, password` | session, user |
| `auth-recover-start` | `username, recoveryCode` | single-use `ticket`, expiry |
| `auth-recover-finish` | `ticket, password, passwordConfirm` | session, **new recovery code (once)** |
| `auth-change-password` | `currentPassword, password, passwordConfirm` (JWT) | `ok` |
| `admin-users` | `action: list \| set-status \| reset-password \| new-recovery-code` (JWT + admin role) | account list / result |

All of them answer with `Cache-Control: private, no-store`, only from allow-listed
origins, and with the same generic message for wrong usernames and wrong passwords.

Recovery code format: 16 characters in four groups (`7F3K-9QXB-M2YD-4RTZ`), 80
random bits from Crockford's base32 (no I, L, O, U). Stored as PBKDF2-SHA256,
210,000 iterations, 16-byte random salt, compared in constant time. Typing it in
lowercase or without dashes works. It is shown once, cannot be re-read by anyone
(including administrators), and rotates on every reset.

Rate limits (fixed windows, per username and per IP):

| Action | Limit |
| --- | --- |
| Login | 10 / 5 min per username, 40 / 5 min per IP |
| Recovery start | 5 / 15 min per username, 30 / hour per IP |
| Registration | 10 / hour per IP |
| Reset finish | 15 / hour per IP |
| Admin actions | 120 / 5 min per admin |

## Setup

### 1. Create the project

Create a project at [supabase.com](https://supabase.com) (Free tier is fine for
~80 people). Copy **Project URL** and the **anon / publishable** key from
*Project Settings → API*.

### 2. Create the schema

Open **SQL Editor**, paste the whole of
[`supabase/migrations/20261128000001_init.sql`](../supabase/migrations/20261128000001_init.sql)
and run it. It is idempotent, so a second run is harmless.

### 3. Turn off public sign-up

*Authentication → Sign In / Providers → Email*: keep the provider enabled (the
internal identifiers use it) and make sure **Allow new users to sign up** is
**off**. Accounts are created only by `auth-register` with the service role;
otherwise anyone with the anon key could create users and skip the username rules.

### 4. Local secrets

```bash
cp .env.example .env.local
# fill in SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, ALLOWED_ORIGINS
```

`.env.local` is git-ignored. The service_role key is only ever read by the
Supabase CLI in the next step — it never reaches the site.

### 5. Deploy the functions and their secrets

```bash
bun x supabase login                     # one browser approval
bun x supabase secrets set --env-file .env.local --project-ref <ref>
bun x supabase functions deploy --project-ref <ref>
```

`ALLOWED_ORIGINS` must include the exact GitHub Pages origin, e.g.
`https://<user>.github.io` (or `https://*.github.io` while testing) and
`http://127.0.0.1:5179` for local work.

### 6. Point the frontend at the project

```bash
bun scripts/configure.mjs    # writes src/supabase-config.js with URL + anon key
```

Commit `src/supabase-config.js` — it holds public values only. With an empty config
the app runs in local-only mode (no accounts), which is what a fresh clone does
until this step is run.

### 7. Make yourself the administrator

Register through the app, then run this once in the SQL Editor:

```sql
update public.profiles set role = 'admin' where username_lower = 'your-username';
```

Reload the app: **Settings → Account → Manage accounts**.

## Daily operations

- **Someone forgot their password and has their code**: they use
  *Forgot your password?* → username + code → new password. The old code is
  invalidated and a new one is shown.
- **Someone lost their code**: verify their identity in person, then
  *Manage accounts → New recovery code* and hand them the code. Their old code
  stops working immediately.
- **Someone forgot their password without a code**: *Reset password* sets a
  temporary password for them; they change it after signing in.
- **Account abuse**: *Disable* blocks login immediately (the account is banned in
  Supabase Auth as well as flagged). *Reactivate* reverses it. Administrator
  accounts can only be disabled with SQL access, to prevent lock-out.

## What administrators can and cannot see

Can: username, full name, role, status, creation date, last sign-in, and the
recovery code they have just generated.

Cannot: passwords (bcrypt hashes live in `auth.users`, outside this schema), the
stored recovery hash/salt, or a previously issued recovery code. Those columns are
not granted to any client role and no function returns them.

## Security notes

- The browser stores the Supabase session (access + refresh token), which is the
  standard pattern for a static SPA. Access tokens last an hour by default and are
  refreshed automatically; set a shorter *JWT expiry* in *Authentication → Sessions*
  if you want a tighter window. Changing a password does not retroactively kill
  tokens that are already issued, so shorten that window if it matters to you.
- Every privileged decision is re-made server-side: the admin function re-reads
  `profiles.role` from the database on every call and never trusts a client claim.
- CORS is an allowlist, not `*`, and every function also rejects requests whose
  `Origin` is not on it before touching data.
- Recovery codes are compared in constant time; unknown usernames spend the same
  PBKDF2 work as real ones, so timing does not reveal which accounts exist.
- localStorage is per account (`podiolite.v1.<user-id>`). On the first sign-in,
  existing `podiolite.v1` data is imported into that user's empty workspace and the
  legacy key is removed, so a second person on the same computer cannot inherit it.

## Test checklist

Run against a real project (two accounts, one admin):

- [ ] register without an email; recovery code shown once
- [ ] duplicate username rejected, including different casing
- [ ] login with username + password; wrong password gives the generic error
- [ ] reload restores the session; sign out clears it
- [ ] recovery with the correct code works and rotates the code
- [ ] the old recovery code fails after rotation
- [ ] full name alone cannot reset anything
- [ ] 6th recovery attempt inside 15 minutes returns 429
- [ ] account A cannot read or write account B's `workspaces` row
- [ ] a non-admin calling `admin-users` gets 403
- [ ] `psql`/SQL check: `profiles.recovery_hash` is a base64 PBKDF2 value, never the code
- [ ] disabling an account blocks login; reactivating restores it
