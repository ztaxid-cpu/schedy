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
  //
  // Seven-step carousel. Visuals mirror the "Podio Register" mock; the fields
  // are the ones auth-register actually accepts (no email, no code on this
  // screen). Step 06's button IS the Join action: it packs the collected
  // values into the hidden #register-form and submits it through actions.js.
  // Success still lands on V.newRecovery, so codeScreenHTML shows the recovery
  // code returned by the Edge Function.

  var REGISTER_STEPS = [
    { color: '#FF1010', fg: '#000000', title: 'Welcome',
      sub: 'Let us get you set up. It takes about a minute.', cta: 'Get started' },
    { color: '#FF8500', fg: '#000000', title: 'Your name',
      sub: 'What should we call you?',
      label: 'Full name', name: 'fullName', type: 'text', ph: 'Ada Lovelace',
      autocomplete: 'name' },
    { color: '#FFD600', fg: '#000000', title: 'Username',
      sub: 'This is what you will sign in with.',
      label: 'Username', name: 'username', type: 'text', ph: 'ada.lovelace',
      autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false' },
    { color: '#00C853', fg: '#000000', title: 'Password',
      sub: 'At least 10 characters. A short phrase is easier to remember.',
      label: 'Password', name: 'password', type: 'password', ph: 'Create a password',
      autocomplete: 'new-password' },
    { color: '#087BFF', fg: '#000000', title: 'Confirm',
      sub: 'Type your password once more.',
      label: 'Confirm password', name: 'passwordConfirm', type: 'password', ph: 'Repeat password',
      autocomplete: 'new-password' },
    { color: '#4930E8', fg: '#FFFFFF', title: 'Ready?',
      sub: 'We will create your account and show your recovery code next.',
      kind: 'review', cta: 'Create my account' },
    { color: '#B000F5', fg: '#FFFFFF', title: 'All set',
      sub: 'Your account is ready. Welcome aboard.', cta: 'Start over', final: true }
  ];

  function registerState() {
    if (!V.registerSteps) V.registerSteps = { step: 0, values: {} };
    return V.registerSteps;
  }

  // Mirrors supabase/functions/_shared/validate.ts so mistakes are caught
  // before the round-trip. The Edge Function is still the source of truth.
  function registerStepError(name, value, values) {
    value = value || '';
    if (name === 'fullName') {
      var full = value.trim().replace(/\s+/g, ' ');
      if (!full) return 'Enter your full name.';
      if (full.length < 2) return 'That name is too short.';
      if (full.length > 80) return 'Use at most 80 characters.';
      if (!/[a-zA-Z]/.test(full)) return 'Use letters for your name.';
    }
    if (name === 'username') {
      var user = value.trim();
      if (!user) return 'Choose a username.';
      if (user.length < 3) return 'Use at least 3 characters.';
      if (user.length > 32) return 'Use at most 32 characters.';
      if (!/^[a-z0-9](?:[a-z0-9._-]{1,30})[a-z0-9]$/i.test(user)) {
        return 'Use letters, numbers, dots, dashes or underscores — starting and ending with a letter or number.';
      }
      if (['admin','administrator','root','support','system','podio','podiolite','superuser','moderator']
            .indexOf(user.toLowerCase()) !== -1) {
        return 'That username is reserved.';
      }
    }
    if (name === 'password') {
      if (!value) return 'Choose a password.';
      if (value.length < 10) return 'Use at least 10 characters.';
      if (value.length > 200) return 'Use at most 200 characters.';
      if (value !== value.trim()) return 'Remove spaces at the start or end.';
      if (values.username && value.toLowerCase().indexOf(values.username.toLowerCase()) !== -1) {
        return 'Do not include your username in the password.';
      }
    }
    if (name === 'passwordConfirm') {
      if (!value) return 'Repeat the password.';
      if (values.password !== value) return 'The passwords do not match.';
    }
    return '';
  }

  function registerIdleTileHTML(def, index, done) {
    return (
      '<div class="reg-tile idle" style="background:' + def.color + ';color:' + def.fg + ';width:88px">' +
      '<div class="reg-tile-idle">' +
      '<div class="reg-tile-idle-mark">' +
      (done ? '✓' : C.esc(String(index + 1).padStart(2, '0'))) +
      '</div>' +
      '<div class="reg-tile-idle-title">' + C.esc(def.title) + '</div>' +
      '</div>' +
      '</div>'
    );
  }

  function registerActiveTileHTML(def, index, state) {
    var btnFg = def.fg === '#000000' ? '#FFFFFF' : '#000000';
    var widget = '';

    if (def.name) {
      var value = state.values[def.name] || '';
      widget =
        '<div class="reg-field">' +
        '<label class="reg-label" for="reg-step-' + C.esc(def.name) + '">' + C.esc(def.label) + '</label>' +
        '<input class="reg-input" id="reg-step-' + C.esc(def.name) + '" name="' + C.esc(def.name) + '"' +
        ' type="' + C.esc(def.type) + '" placeholder="' + C.esc(def.ph) + '"' +
        ' value="' + C.esc(def.type === 'password' ? '' : value) + '"' +
        ' autocomplete="' + C.esc(def.autocomplete) + '"' +
        (def.autocapitalize ? ' autocapitalize="' + C.esc(def.autocapitalize) + '"' : '') +
        (def.spellcheck ? ' spellcheck="' + C.esc(def.spellcheck) + '"' : '') +
        ' />' +
        '</div>';
    } else if (def.kind === 'review') {
      widget =
        '<div class="reg-field reg-review">' +
        '<div class="reg-review-row"><span>Name</span><strong>' + C.esc(state.values.fullName || '—') + '</strong></div>' +
        '<div class="reg-review-row"><span>Username</span><strong>' + C.esc(state.values.username || '—') + '</strong></div>' +
        '<div class="reg-review-row"><span>Password</span><strong>' +
        (state.values.password ? '•'.repeat(Math.min(12, state.values.password.length)) : '—') +
        '</strong></div>' +
        '</div>';
    } else if (def.final) {
      widget = '<div class="reg-final-note">Your recovery code is on the next screen. Save it somewhere safe.</div>';
    }

    var nextAttr = def.final ? ' data-register-restart="1"' : ' data-register-next="1"';
    var backBtn = index > 0
      ? '<button type="button" class="reg-back" data-register-back="1" style="color:' + def.fg + '">Back</button>'
      : '';

    return (
      '<div class="reg-tile active" style="background:' + def.color + ';color:' + def.fg + ';width:320px">' +
      '<div class="reg-tile-body">' +
      '<div class="reg-tile-num">' + C.pad(index + 1) + ' / ' + C.pad(REGISTER_STEPS.length) + '</div>' +
      '<h2 class="reg-tile-title">' + C.esc(def.title) + '</h2>' +
      '<p class="reg-tile-sub">' + C.esc(def.sub) + '</p>' +
      widget +
      '<div class="reg-tile-actions">' +
      '<button type="button" class="reg-cta"' + nextAttr +
      ' style="background:' + def.fg + ';color:' + btnFg + '">' + C.esc(def.cta) + '</button>' +
      backBtn +
      '</div>' +
      '</div>' +
      '</div>'
    );
  }

  var register = {
    html: function () {
      // Success path: unchanged — codeScreenHTML renders V.newRecovery.code.
      if (V.newRecovery && V.newRecovery.code) {
        return codeScreenHTML(V.newRecovery.code, V.newRecovery.notice, 'Save your recovery code');
      }

      var state = registerState();
      var tiles = REGISTER_STEPS.map(function (def, i) {
        return i === state.step
          ? registerActiveTileHTML(def, i, state)
          : registerIdleTileHTML(def, i, i < state.step);
      }).join('');
      var offset = -(state.step * (88 + 12) + 320 / 2);

      return (
        '<div class="auth-box reg-box">' +
        brandMark() +
        '<div class="reg-head">' +
        '<h1>Create your account</h1>' +
        '<p class="muted">Step ' + (state.step + 1) + ' of ' + REGISTER_STEPS.length + '</p>' +
        '</div>' +
        configWarning() +
        '<div class="reg-viewport"><div class="reg-track" id="reg-track" style="transform:translateX(' +
        offset + 'px)">' + tiles + '</div></div>' +
        '<div class="auth-error" id="form-error" hidden></div>' +
        // Hidden form keeps the submit path in actions.js untouched.
        '<form id="register-form" novalidate hidden>' +
        '<input name="fullName" />' +
        '<input name="username" />' +
        '<input name="password" type="password" />' +
        '<input name="passwordConfirm" type="password" />' +
        '</form>' +
        '<p class="auth-alt" style="text-align:center">Already have one? ' +
        '<a class="link" data-route="/login" href="' + App.router.href('/login') + '">Sign in</a></p>' +
        '</div>'
      );
    },

    /** Advances one step, or (from step 06) submits the hidden form. */
    next: function (form) {
      var state = registerState();
      var def = REGISTER_STEPS[state.step];
      var input = def.name ? document.getElementById('reg-step-' + def.name) : null;
      var box = document.getElementById('form-error');

      function showError(message) {
        if (!box) return;
        box.textContent = message || '';
        box.hidden = !message;
      }

      if (def.name && input) {
        state.values[def.name] = def.type === 'password' ? input.value : input.value.trim();
        var problem = registerStepError(def.name, state.values[def.name], state.values);
        if (problem) {
          showError(problem);
          input.focus();
          return;
        }
      }
      showError('');

      // Step 06: hand the collected values to the real submit handler.
      if (def.kind === 'review') {
        form.fullName.value = state.values.fullName || '';
        form.username.value = state.values.username || '';
        form.password.value = state.values.password || '';
        form.passwordConfirm.value = state.values.passwordConfirm || '';
        form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        return;
      }

      state.step = Math.min(REGISTER_STEPS.length - 1, state.step + 1);
      App.render();
    },

    back: function () {
      var state = registerState();
      state.step = Math.max(0, state.step - 1);
      App.render();
    },

    restart: function () {
      V.registerSteps = { step: 0, values: {} };
      App.render();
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
