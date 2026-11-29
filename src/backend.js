/* Supabase connection: one client for sessions/RLS reads, plus a thin wrapper
   that calls the Edge Functions for anything privileged. */
(function (App) {
  'use strict';

  var cfg = App.supabaseConfig || { url: '', anonKey: '' };
  var configured = !!(cfg.url && cfg.anonKey && window.supabase && window.supabase.createClient);
  var client = null;

  function getClient() {
    if (!configured) return null;
    if (!client) {
      client = window.supabase.createClient(cfg.url, cfg.anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          storageKey: 'podiolite.auth'
        }
      });
    }
    return client;
  }

  async function accessToken() {
    var c = getClient();
    if (!c) return cfg.anonKey;
    var current = await c.auth.getSession();
    return current.data.session ? current.data.session.access_token : cfg.anonKey;
  }

  /**
   * POST to /functions/v1/<name> with the signed-in token (or the anon key for
   * sign-in/registration). Throws an Error carrying `status` and `field`.
   */
  async function call(name, body) {
    if (!configured) throw new Error('This build has no backend configured.');

    async function send(token) {
      var response = await fetch(cfg.url + '/functions/v1/' + name, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.anonKey,
          Authorization: 'Bearer ' + token
        },
        body: JSON.stringify(body || {})
      });
      var payload = null;
      try {
        payload = await response.json();
      } catch (err) {
        payload = {};
      }
      return { response: response, payload: payload };
    }

    var token = await accessToken();
    var first = await send(token);

    // An expired access token is refreshed once, then retried.
    if (first.response.status === 401 && client) {
      var refreshed = await client.auth.refreshSession();
      if (refreshed.data && refreshed.data.session) {
        first = await send(refreshed.data.session.access_token);
      }
    }

    if (!first.response.ok) {
      var error = new Error((first.payload && first.payload.error) || 'Request failed.');
      error.status = first.response.status;
      error.field = (first.payload && first.payload.field) || '';
      throw error;
    }
    return first.payload || {};
  }

  App.backend = {
    cfg: cfg,
    configured: configured,
    client: getClient(),
    call: call,
    accessToken: accessToken
  };
})(window.App);
