// Podio Lite — hosted Worker.
// Serves the built static app and a tiny per-user API:
//   GET /api/state  -> { user, data, updatedAt }   (401 when signed out)
//   PUT /api/state  -> saves the signed-in user's data (403 for foreign origins)
// Data is keyed by the session's user.sub; never by anything in the request body.

import { createFreebuffAuth, isSameOriginRequest } from '@freebuff/auth';

const MAX_BODY_BYTES = 2 * 1024 * 1024;

let auth = null;
let schemaReady = false;

function getAuth(env) {
  if (auth) return auth;
  const origin = env.APP_ORIGIN || '';
  const insecureLocalhost = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);

  auth = createFreebuffAuth({
    clientId: env.FREEBUFF_CLIENT_ID,
    issuer: env.FREEBUFF_ISSUER,
    baseUrl: origin,
    allowInsecureLocalhost: insecureLocalhost
  });
  return auth;
}

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store'
    }
  });
}

function publicUser(user) {
  return {
    sub: user.sub,
    name: typeof user.name === 'string' ? user.name : null,
    email: typeof user.email === 'string' ? user.email : null,
    picture: typeof user.picture === 'string' ? user.picture : null
  };
}

async function ensureSchema(env) {
  if (schemaReady) return;
  await env.DB.prepare(
    'CREATE TABLE IF NOT EXISTS state (owner TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)'
  ).run();
  schemaReady = true;
}

async function handleState(request, env, authInstance) {
  const user = await authInstance.getUser(request);
  if (!user || !user.sub) return json({ error: 'Sign in required' }, 401);

  await ensureSchema(env);

  if (request.method === 'GET') {
    const row = await env.DB.prepare('SELECT data, updated_at FROM state WHERE owner = ?')
      .bind(user.sub)
      .first();

    let data = null;
    if (row && row.data) {
      try {
        data = JSON.parse(row.data);
      } catch (err) {
        data = null;
      }
    }

    return json({
      user: publicUser(user),
      data: data,
      updatedAt: row ? row.updated_at : null
    });
  }

  if (request.method === 'PUT') {
    if (!isSameOriginRequest(request, env.APP_ORIGIN)) {
      return new Response(null, { status: 403 });
    }

    const declared = Number(request.headers.get('content-length') || 0);
    if (declared > MAX_BODY_BYTES) return json({ error: 'Too large' }, 413);

    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return json({ error: 'Too large' }, 413);

    let data;
    try {
      data = JSON.parse(text);
    } catch (err) {
      return json({ error: 'Invalid JSON' }, 400);
    }

    if (!data || !Array.isArray(data.items) || !Array.isArray(data.tasks)) {
      return json({ error: 'Expected { items: [], tasks: [] }' }, 400);
    }

    const now = Date.now();
    await env.DB.prepare(
      'INSERT INTO state (owner, data, updated_at) VALUES (?, ?, ?) ' +
        'ON CONFLICT(owner) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at'
    )
      .bind(user.sub, JSON.stringify(data), now)
      .run();

    return json({ ok: true, updatedAt: now });
  }

  return new Response(null, { status: 405, headers: { Allow: 'GET, PUT' } });
}

export default {
  fetch(request, env) {
    const authInstance = getAuth(env);

    return authInstance.wrap(async function (wrappedRequest) {
      const url = new URL(wrappedRequest.url);

      if (url.pathname === '/api/state') {
        return handleState(wrappedRequest, env, authInstance);
      }

      if (url.pathname.startsWith('/api/')) {
        return json({ error: 'Not found' }, 404);
      }

      // App routes are client-side: send deep links to the shell at the base so
      // its relative asset URLs resolve, carrying the path in the query string
      // (src/router.js puts the clean URL back). Assets keep their extensions.
      if (
        wrappedRequest.method === 'GET' &&
        url.pathname !== '/' &&
        !url.pathname.startsWith('/auth/') &&
        !/\.[a-z0-9]+$/i.test(url.pathname)
      ) {
        return Response.redirect(new URL('?/' + url.pathname.slice(1), url.origin).toString(), 302);
      }

      return env.ASSETS.fetch(wrappedRequest);
    })(request);
  }
};
