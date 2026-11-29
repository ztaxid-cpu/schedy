/* Session + account service behind the auth screens.
   Owns the Supabase session, the signed-in profile and the Edge Function calls
   for sign-in, registration, recovery and password changes. main.js awaits
   App.auth.boot() before its first render. */
(function (App) {
  'use strict';

  var B = App.backend;
  var client = B && B.client ? B.client : null;

  function configured() {
    return !!(B && B.configured && client);
  }

  function profileFromUser(user) {
    if (!user) return null;
    return {
      user_id: user.id,
      username: user.username || '',
      full_name: user.fullName || '',
      role: user.role || 'user',
      must_change_password: !!user.mustChangePassword,
      created_at: user.createdAt || ''
    };
  }

  async function loadProfile() {
    if (!configured() || !auth.session) return null;
    var user = auth.session.user || {};
    if (!user.id) return null;
    var result = await client
      .from('profiles')
      .select('user_id, username, full_name, role, disabled, created_at, must_change_password')
      .eq('user_id', user.id)
      .maybeSingle();
    if (!result.error && result.data) auth.profile = result.data;
    return auth.profile;
  }

  /** Stores the tokens returned by the Edge Functions in the Supabase client,
      so later RLS reads and writes carry the user's JWT. */
  async function adopt(payload) {
    auth.profile = profileFromUser(payload.user);
    if (!payload.session || !payload.session.access_token) {
      auth.session = null;
      return;
    }
    var session = null;
    if (configured()) {
      var adopted = await client.auth.setSession({
        access_token: payload.session.access_token,
        refresh_token: payload.session.refresh_token
      });
      session = adopted && adopted.data ? adopted.data.session : null;
    }
    auth.session = session || {
      access_token: payload.session.access_token,
      refresh_token: payload.session.refresh_token,
      user: payload.user ? { id: payload.user.id } : {}
    };
    if (configured()) await loadProfile();
  }

  async function signIn(username, password) {
    var out = await B.call('auth-login', { username: username, password: password });
    await adopt(out);
    return out;
  }

  async function register(values) {
    var out = await B.call('auth-register', values);
    await adopt(out);
    return out;
  }

  function recoverStart(username, recoveryCode) {
    return B.call('auth-recover-start', { username: username, recoveryCode: recoveryCode });
  }

  async function recoverFinish(ticket, password, passwordConfirm) {
    var out = await B.call('auth-recover-finish', {
      ticket: ticket,
      password: password,
      passwordConfirm: passwordConfirm
    });
    await adopt(out);
    return out;
  }

  function changePassword(currentPassword, password, passwordConfirm) {
    return B.call('auth-change-password', {
      currentPassword: currentPassword,
      password: password,
      passwordConfirm: passwordConfirm
    });
  }

  async function logout() {
    if (client) {
      try {
        await client.auth.signOut();
      } catch (err) {
        /* the local session is cleared below either way */
      }
    }
    auth.session = null;
    auth.profile = null;
  }

  function signedIn() {
    return !!(auth.session && auth.session.user);
  }

  function displayName() {
    var profile = auth.profile || {};
    if (profile.full_name) return profile.full_name;
    if (profile.username) return profile.username;
    var user = auth.session && auth.session.user;
    var meta = user && user.user_metadata;
    return (meta && (meta.full_name || meta.username)) || '';
  }

  function isAdmin() {
    return !!(auth.profile && auth.profile.role === 'admin');
  }

  async function boot() {
    if (!configured()) return;
    try {
      var restored = await client.auth.getSession();
      var session = restored && restored.data ? restored.data.session : null;
      auth.session = session || null;
      if (session) await loadProfile();
    } catch (err) {
      auth.session = null;
      auth.profile = null;
    }

    client.auth.onAuthStateChange(function (event, next) {
      if (event === 'SIGNED_OUT') {
        auth.session = null;
        auth.profile = null;
        if (App.render) App.render();
        return;
      }
      if (next && (!auth.session || auth.session.access_token !== next.access_token)) {
        auth.session = next;
        loadProfile().then(function () {
          if (App.render) App.render();
        });
      }
    });
  }

  var auth = {
    session: null,
    profile: null,
    boot: boot,
    signIn: signIn,
    register: register,
    recoverStart: recoverStart,
    recoverFinish: recoverFinish,
    changePassword: changePassword,
    logout: logout,
    signedIn: signedIn,
    displayName: displayName,
    isAdmin: isAdmin,
    loadProfile: loadProfile
  };

  App.auth = auth;
})(window.App);
