# Schedy redesign integration

The active `index.html` now uses the supplied `schedy (9)(3).html` interface. The existing Supabase project configuration, Edge Functions, username/password authentication, recovery-code endpoints, and `workspaces` table remain in place.

## What changed
- Replaced the prototype email/OTP screens with username/password sign-in and full-name/username/password registration.
- Registration still calls the existing `auth-register` Edge Function and displays its one-time recovery code.
- Password recovery calls the existing `auth-recover-start` and `auth-recover-finish` functions.
- The redesigned workspace data is stored under `_schedyV2` in the existing per-user `workspaces.data` JSON object. Existing legacy `spaces`, `items`, `tasks`, and `settings` fields are retained alongside it for rollback/compatibility.
- Existing `src/` auth/backend modules and Supabase migrations/functions are preserved.

## Important limitations to test
- The redesigned prototype contains separate collaboration/chat code that expects a Firestore-style `chatDb` provider. This integration does not silently substitute it with Supabase; validate the Chat, live collaboration, and notifications modules before using them with real employees.
- The new dashboard's broader workspace schema is distinct from the old app schema. The old data is retained in the `workspaces.data` object and a one-way converter imports old items/tasks into the redesigned schema. Do not delete the original `src/` modules or database fields.
- The account recovery prompts are functional but intentionally basic; a later UI pass should replace browser prompts with a dedicated recovery screen.

## Local testing
1. Keep `.env.local` on your own machine. It is intentionally not included in this ZIP.
2. Ensure `src/supabase-config.js` contains only the project URL and publishable/anon key (never a service-role key).
3. Serve the repository over HTTP, not by opening `index.html` as a `file://` URL.
4. Test an existing account first, confirm its old items/tasks appear, create/edit a task, refresh, and verify it persists.
5. Test registration with a separate test account and save the recovery code. Test password recovery before deploying.
6. Verify Chat, workspace invitations, files, standups, automations, and reports independently; some prototype collaboration features still need a Supabase-specific implementation.

## Rollback
The previous entrypoint is preserved as `index.previous.html`. Restore it as `index.html` if the redesign fails testing.
