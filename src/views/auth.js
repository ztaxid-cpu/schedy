/* Account pages: sign in, register, recovery and administrator tools. */
(function (App) {
  'use strict';

  var C = App.core;
  var V = App.viewState;

  function esc(value) {
    return C.esc(value == null ? '' : String(value));
  }

  function brandMark() {
    return '<span class="brand-mark" aria-hidden="true"></span>';
  }

  function errorBox() {
    return '<div class="auth-error" id="form-error" hidden></div>';
  }

  function configWarning() {
    if (App.backend.configured) return '';
    return (
      '<div class="warn-box">No backend is configured in this build, so the app is running in local-only mode. ' +
      'Add the Supabase URL and anon key (see docs/AUTH.md) to enable accounts.</div>'
    );
  }

  function codeScreenHTML(code, notice, title) {
    return (
      '<div class="auth-box">' +
      brandMark() +
      '<h1>' + esc(title) + '</h1>' +
      '<p class="muted">Write this down or copy it into a password manager now.</p>' +
      '<div class="code-block" id="recovery-code">' + esc(code) + '</div>' +
      '<div class="warn-box">' + esc(notice) + '</div>' +
      '<div class="auth-actions">' +
      '<button class="btn" data-action="copy-code">Copy code</button>' +
      '<button class="btn primary" data-action="code-saved">I saved it — continue</button>' +
      '</div>' +
      '</div>'
    );
  }

  // ------------------------------------------------------------------ login --
  var login = {
    html: function () {
      var username = V.loginUsername || '';
      return (
        '<div class="auth-box">' +
        brandMark() +
        '<h1>Sign in</h1>' +
        '<p class="muted">Use the username and password you registered with.</p>' +
        configWarning() +
        '<form id="login-form" class="auth-form" novalidate>' +
        '<label class="lbl" for="login-username">Username</label>' +
        '<input class="input" id="login-username" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" value="' +
        esc(username) + '" />' +
        '<label class="lbl" for="login-password">Password</label>' +
        '<input class="input" id="login-password" name="password" type="password" autocomplete="current-password" />' +
        errorBox() +
        '<div class="auth-actions">' +
        '<button class="btn primary" type="submit">Sign in</button>' +
        '<a class="link" data-route="/recover" href="' + App.router.href('/recover') + '">Forgot your password?</a>' +
        '</div>' +
        '</form>' +
        '<p class="auth-alt">New here? <a class="link" data-route="/register" href="' +
        App.router.href('/register') + '">Create an account</a></p>' +
        '</div>'
      );
    }
  };

  // --------------------------------------------------------------- register --
  var register = {
    html: function () {
      if (V.newRecovery && V.newRecovery.code) {
        return codeScreenHTML(V.newRecovery.code, V.newRecovery.notice, 'Save your recovery code');
      }

      var values = V.registerValues || {};
      return (
        '<div class="auth-box">' +
        brandMark() +
        '<h1>Create your account</h1>' +
        '<p class="muted">No email needed — pick a username and a password. You will get a recovery code to save.</p>' +
        configWarning() +
        '<form id="register-form" class="auth-form" novalidate>' +
        '<label class="lbl" for="reg-name">Full name</label>' +
        '<input class="input" id="reg-name" name="fullName" autocomplete="name" value="' + esc(values.fullName) + '" />' +
        '<label class="lbl" for="reg-username">Username</label>' +
        '<input class="input" id="reg-username" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" value="' +
        esc(values.username) + '" />' +
        '<p class="hint">3–32 characters: letters, numbers, dots, dashes or underscores.</p>' +
        '<label class="lbl" for="reg-password">Password</label>' +
        '<input class="input" id="reg-password" name="password" type="password" autocomplete="new-password" />' +
        '<p class="hint">At least 10 characters. A short phrase is easier to remember than a jumble.</p>' +
        '<label class="lbl" for="reg-password2">Confirm password</label>' +
        '<input class="input" id="reg-password2" name="passwordConfirm" type="password" autocomplete="new-password" />' +
        errorBox() +
        '<div class="auth-actions">' +
        '<button class="btn primary" type="submit">Create account</button>' +
        '<a class="link" data-route="/login" href="' + App.router.href('/login') + '">I already have one</a>' +
        '</div>' +
        '</form>' +
        '</div>'
      );
    }
  };

  // ---------------------------------------------------------------- recover --
  var recover = {
    html: function () {
      var state = V.recover || {};

      if (state.code) {
        return codeScreenHTML(
          state.code,
          'This replaced your previous code. Save it now — it will not be shown again.',
          'Your new recovery code'
        );
      }

      if (state.ticket) {
        return (
          '<div class="auth-box">' +
          brandMark() +
          '<h1>Choose a new password</h1>' +
          '<p class="muted">Your recovery code was accepted' +
          (state.username ? ' for <strong>' + esc(state.username) + '</strong>' : '') +
          '. Pick a new password to finish.</p>' +
          '<form id="reset-form" class="auth-form" novalidate>' +
          '<label class="lbl" for="reset-password">New password</label>' +
          '<input class="input" id="reset-password" name="password" type="password" autocomplete="new-password" />' +
          '<label class="lbl" for="reset-password2">Confirm new password</label>' +
          '<input class="input" id="reset-password2" name="passwordConfirm" type="password" autocomplete="new-password" />' +
          errorBox() +
          '<div class="auth-actions">' +
          '<button class="btn primary" type="submit">Set new password</button>' +
          '<button class="btn ghost" type="button" data-action="recover-restart">Start over</button>' +
          '</div>' +
          '</form>' +
          '</div>'
        );
      }

      return (
        '<div class="auth-box">' +
        brandMark() +
        '<h1>Reset with your recovery code</h1>' +
        '<p class="muted">Enter your username and the recovery code you saved when you registered. ' +
        'Your full name cannot be used to reset a password.</p>' +
        configWarning() +
        '<form id="recover-form" class="auth-form" novalidate>' +
        '<label class="lbl" for="rec-username">Username</label>' +
        '<input class="input" id="rec-username" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" value="' +
        esc(state.username || '') + '" />' +
        '<label class="lbl" for="rec-code">Recovery code</label>' +
        '<input class="input" id="rec-code" name="recoveryCode" autocomplete="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX" />' +
        errorBox() +
        '<div class="auth-actions">' +
        '<button class="btn primary" type="submit">Continue</button>' +
        '<a class="link" data-route="/login" href="' + App.router.href('/login') + '">Back to sign in</a>' +
        '</div>' +
        '</form>' +
        '<p class="hint">Lost your code? An administrator can issue a replacement after verifying who you are.</p>' +
        '</div>'
      );
    }
  };

  // ------------------------------------------------------------------ admin --
  var admin = {
    accounts: null,
    loading: false,
    error: '',
    message: '',
    panel: null,

    load: function () {
      if (!App.backend.configured || admin.loading) return;
      admin.loading = true;
      admin.error = '';
      App.backend
        .call('admin-users', { action: 'list' })
        .then(function (out) {
          admin.accounts = out.accounts || [];
        })
        .catch(function (err) {
          admin.error = err.message || 'Could not load accounts.';
          admin.accounts = [];
        })
        .then(function () {
          admin.loading = false;
          App.render();
        });
    },

    html: function () {
      if (!App.auth.isAdmin()) {
        return (
          '<div class="auth-box">' +
          '<h1>Administrators only</h1>' +
          '<p class="muted">Your account does not have administrator access.</p>' +
          '<div class="auth-actions"><a class="btn" data-route="/" href="' + App.router.href('/') + '">Back to Podio Lite</a></div>' +
          '</div>'
        );
      }

      if (admin.accounts === null && !admin.loading) admin.load();

      var rows = (admin.accounts || []).map(function (account) {
        var status = account.disabled
          ? '<span class="badge off">Disabled</span>'
          : '<span class="badge ok">Active</span>';
        var role = account.role === 'admin' ? '<span class="badge">Admin</span>' : '';
        var toggle = account.role === 'admin'
          ? '<span class="hint">SQL only</span>'
          : '<button class="btn sm" data-action="admin-toggle" data-id="' + esc(account.userId) +
            '" data-disabled="' + (account.disabled ? '1' : '0') + '">' +
            (account.disabled ? 'Reactivate' : 'Disable') + '</button>';

        return (
          '<tr>' +
          '<td><strong>' + esc(account.username) + '</strong><div class="hint">' + esc(account.fullName) + '</div></td>' +
          '<td>' + status + ' ' + role + '</td>' +
          '<td>' + esc(C.shortDate ? C.shortDate(account.createdAt) : String(account.createdAt).slice(0, 10)) + '</td>' +
          '<td class="admin-actions">' +
          toggle +
          '<button class="btn sm" data-action="admin-reset" data-id="' + esc(account.userId) + '">Reset password</button>' +
          '<button class="btn sm" data-action="admin-code" data-id="' + esc(account.userId) + '">New recovery code</button>' +
          '</td>' +
          '</tr>'
        );
      });

      var panel = '';
      if (admin.panel && admin.panel.mode === 'reset') {
        panel =
          '<form id="admin-reset-form" class="auth-form admin-panel" data-id="' + esc(admin.panel.userId) + '" novalidate>' +
          '<label class="lbl" for="admin-new-password">Temporary password for ' + esc(admin.panel.username) + '</label>' +
          '<input class="input" id="admin-new-password" name="password" type="password" autocomplete="new-password" />' +
          '<p class="hint">Share it in person. The user should change it after signing in.</p>' +
          errorBox() +
          '<div class="auth-actions">' +
          '<button class="btn primary" type="submit">Set temporary password</button>' +
          '<button class="btn ghost" type="button" data-action="admin-cancel">Cancel</button>' +
          '</div>' +
          '</form>';
      }

      var codePanel = '';
      if (admin.panel && admin.panel.mode === 'code' && admin.panel.code) {
        codePanel =
          '<div class="admin-panel">' +
          '<p class="lbl">Replacement recovery code for ' + esc(admin.panel.username) + '</p>' +
          '<div class="code-block">' + esc(admin.panel.code) + '</div>' +
          '<div class="warn-box">Give this to the user in person. It replaces their old code and is shown only once.</div>' +
          '<div class="auth-actions">' +
          '<button class="btn" data-action="copy-code">Copy code</button>' +
          '<button class="btn ghost" data-action="admin-cancel">Done</button>' +
          '</div>' +
          '</div>';
      }

      return (
        '<div class="admin-wrap">' +
        '<div class="admin-head">' +
        '<div><h1>Accounts</h1><p class="muted" style="margin:4px 0 0">' +
        (admin.accounts ? admin.accounts.length : 0) + ' registered</p></div>' +
        '<div class="auth-actions"><button class="btn sm" data-action="admin-refresh">Refresh</button></div>' +
        '</div>' +
        (admin.error ? '<div class="auth-error">' + esc(admin.error) + '</div>' : '') +
        '<div class="auth-ok" id="admin-message"' + (admin.message ? '' : ' hidden') + '>' + esc(admin.message) + '</div>' +
        panel + codePanel +
        (admin.loading && !admin.accounts ? '<p class="muted">Loading accounts…</p>' : '') +
        '<table class="admin-table"><thead><tr><th>Account</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead>' +
        '<tbody>' + rows.join('') + '</tbody></table>' +
        '<p class="hint">Passwords are hashed by Supabase Auth and cannot be viewed here. Recovery codes are stored only as hashes.</p>' +
        '</div>'
      );
    }
  };

  App.views.login = login;
  App.views.register = register;
  App.views.recover = recover;
  App.views.admin = admin;
})(window.App);
