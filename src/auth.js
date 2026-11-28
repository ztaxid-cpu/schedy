/* Session state: restore on load, sign in/out, profile, recovery and password
   changes. Every privileged step goes through App.backend.call (Edge Functions). */
(function (App) {
  'use strict';

  var B = App.backend;

  function profileFromUser(user) {
    return user
      ? {
          user_id: user.id,
          username: user.username,
          full_name: user.fullName,
          role: user.role,
          must_change_password: !!user.mustChangePassword
        }
      : null;
  }

  var auth = {
    ready: false,
    session: null,
    profile: null,

    signedIn: function () {
      return !!(B.configured && auth.session);
    },

    isAdmin: function () {
      return !!(auth.profile && auth.profile.role === 'admin');
    },

    displayName: function () {
      if (auth.profile && auth.profile.full_name) return auth.profile.full_name;
      if (auth.profile && auth.profile.username) return auth.profile.username;
      return '';
    },

    /** Restores a stored session and loads the profile behind it. */
    boot: async function () {
      if (!B.configured) {
        auth.ready = true;
        return;
      }
      try {
        var current = await B.client.auth.getSession();
        auth.session = (current.data && current.data.session) || null;
        if (auth.session) await auth.refreshProfile();
        B.client.auth.onAuthStateChange(function (event, session) {
          auth.session = session || null;
          if (!session) auth.profile = null;
        });
      } catch (err) {
        auth.session = null;
        auth.profile = null;
      }
      auth.ready = true;
    },

    refreshProfile: async function () {
      if (!auth.session) {
        auth.profile = null;
        return null;
      }
      var res = await B.client
        .from('profiles')
        .select('user_id, username, full_name, role, disabled, must_change_password')
        .eq('user_id', auth.session.user.id)
        .single();
      auth.profile = res.error ? null : res.data;
      return auth.profile;
    },

    setSession: async function (session) {
      if (!session) {
        auth.session = null;
        return null;
      }
      var applied = await B.client.auth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token
      });
      auth.session = (applied.data && applied.data.session) || null;
      return auth.session;
    },

    signIn: async function (username, password) {
      var out = await B.call('auth-login', { username: username, password: password });
      await auth.setSession(out.session);
      auth.profile = profileFromUser(out.user) || (await auth.refreshProfile());
      return out;
    },

    register: async function (payload) {
      var out = await B.call('auth-register', payload);
      await auth.setSession(out.session);
      auth.profile = profileFromUser(out.user) || (await auth.refreshProfile());
      return out;
    },

    recoverStart: function (username, recoveryCode) {
      return B.call('auth-recover-start', { username: username, recoveryCode: recoveryCode });
    },

    recoverFinish: async function (ticket, password, passwordConfirm) {
      var out = await B.call('auth-recover-finish', {
        ticket: ticket,
        password: password,
        passwordConfirm: passwordConfirm
      });
      if (out.session) await auth.setSession(out.session);
      if (out.user) auth.profile = profileFromUser(out.user) || (await auth.refreshProfile());
      return out;
    },

    changePassword: function (currentPassword, password, passwordConfirm) {
      return B.call('auth-change-password', {
        currentPassword: currentPassword,
        password: password,
        passwordConfirm: passwordConfirm
      });
    },

    logout: async function () {
      try {
        if (B.client) await B.client.auth.signOut();
      } catch (err) {
        /* still clear local state below */
      }
      auth.session = null;
      auth.profile = null;
      if (App.store && App.store.reset) App.store.reset();
    }
  };

  App.auth = auth;
})(window.App);
