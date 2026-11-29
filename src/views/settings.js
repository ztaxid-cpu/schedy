/* Settings & backup page (/settings). */
(function (App) {
  'use strict';

  var C = App.core;
  var S = App.store;

  function spaceRowsHTML() {
    return S.state.spaces
      .map(function (space) {
        var count = S.state.items.filter(function (i) { return i.space === space.name; }).length;
        return (
          '<div class="space-row">' +
          '<input class="input" data-space-id="' + C.esc(space.id) + '" value="' + C.esc(space.name) + '" />' +
          '<span class="hint">' + count + ' item' + (count === 1 ? '' : 's') + '</span>' +
          '<button class="icon-btn ghost" data-action="delete-space" data-id="' + C.esc(space.id) + '" title="Delete space">✕</button>' +
          '</div>'
        );
      })
      .join('');
  }

  /** Account card: only when a backend is configured and someone is signed in. */
  function accountHTML() {
    if (!App.backend || !App.backend.configured || !App.auth || !App.auth.signedIn()) return '';
    var profile = App.auth.profile || {};

    return (
      '<section class="card settings-card" id="account-card">' +
      '<div class="section-head"><span class="lbl">Account</span><span class="hint">Username and password</span></div>' +
      '<div class="settings-field"><span class="lbl">Username</span><div><strong>' + C.esc(profile.username || '') + '</strong></div></div>' +
      '<div class="settings-field"><span class="lbl">Full name</span><div>' + C.esc(profile.full_name || '') + '</div></div>' +
      (App.auth.isAdmin()
        ? '<div class="row-actions"><a class="btn sm" data-route="/admin" href="' + App.router.href('/admin') + '">Manage accounts</a></div>'
        : '') +
      '<form id="password-form" class="settings-field" novalidate>' +
      '<label class="lbl" for="cur-password">Change password</label>' +
      '<input class="input" id="cur-password" name="currentPassword" type="password" autocomplete="current-password" placeholder="Current password" />' +
      '<input class="input" id="new-password" name="password" type="password" autocomplete="new-password" placeholder="New password" style="margin-top:8px" />' +
      '<input class="input" id="new-password2" name="passwordConfirm" type="password" autocomplete="new-password" placeholder="Confirm new password" style="margin-top:8px" />' +
      '<div class="auth-error" id="password-error" hidden></div>' +
      '<div class="row-actions" style="margin-top:10px">' +
      '<button class="btn sm" type="submit">Update password</button>' +
      '<button class="btn sm ghost" type="button" data-action="logout">Sign out</button>' +
      '</div>' +
      '</form>' +
      '</section>'
    );
  }

  function html() {
    var s = S.settings();

    return (
      '<div class="page-head">' +
      '<div><h1>Settings &amp; backup</h1><p class="muted">Everything here is stored in this browser (and in your account when hosted).</p></div>' +
      '<button class="btn primary" data-action="save-settings">Save changes</button>' +
      '</div>' +

      '<section class="card settings-card">' +
      '<div class="section-head"><span class="lbl">Preferences</span></div>' +
      '<label class="check"><input type="checkbox" id="set-clock24"' +
      (s.clock24 ? ' checked' : '') + ' /> Use 24-hour times</label>' +
      '<label class="check"><input type="checkbox" id="set-weekstart"' +
      (s.weekStart === 1 ? ' checked' : '') + ' /> Week starts on Monday</label>' +
      '<div class="settings-field"><label class="lbl" for="set-default-time">Default time for new tasks</label>' +
      '<input id="set-default-time" type="time" class="input" value="' + C.esc(s.defaultTaskTime) + '" /></div>' +
      '</section>' +

      '<section class="card settings-card">' +
      '<div class="section-head"><span class="lbl">Spaces</span><span class="hint">Groups of items, like Podio apps</span></div>' +
      '<div id="space-rows">' + spaceRowsHTML() + '</div>' +
      '<div class="row-actions">' +
      '<input id="new-space" class="input" placeholder="New space name" />' +
      '<button class="btn ghost sm" data-action="add-space">+ Add space</button>' +
      '</div>' +
      '</section>' +

      '<section class="card settings-card">' +
      '<div class="section-head"><span class="lbl">Backup &amp; data</span></div>' +
      '<div class="row-actions">' +
      '<button class="btn sm" data-action="export-json">Export backup (.json)</button>' +
      '<button class="btn sm" data-action="import-json">Import backup</button>' +
      '<button class="btn sm" data-action="export-csv">Export items (.csv)</button>' +
      '<button class="btn sm" data-action="import-csv">Import items (.csv)</button>' +
      '</div>' +
      '<p class="hint">A backup is the only copy that survives clearing browser data, changing browsers, or moving to another computer.</p>' +
      '</section>' +

      accountHTML()
    );
  }

  /** Read the form, apply it and save. Returns true when something was saved. */
  function save() {
    var c24 = document.getElementById('set-clock24');
    var monday = document.getElementById('set-weekstart');
    var defTime = document.getElementById('set-default-time');
    if (!c24 && !monday && !defTime) return false;

    S.state.settings.clock24 = !!(c24 && c24.checked);
    S.state.settings.weekStart = monday && monday.checked ? 1 : 0;
    if (defTime && defTime.value) S.state.settings.defaultTaskTime = defTime.value;

    var inputs = document.querySelectorAll('#space-rows input[data-space-id]');
    Array.prototype.forEach.call(inputs, function (input) {
      var space = S.findSpace(input.getAttribute('data-space-id'));
      if (!space) return;
      var name = input.value.trim();
      if (!name || name === space.name) return;
      var oldName = space.name;
      space.name = name;
      S.state.items.forEach(function (i) {
        if (i.space === oldName) i.space = name;
      });
      if (App.viewState.space === oldName) App.viewState.space = name;
    });

    S.persist();
    return true;
  }

  App.views = App.views || {};
  App.views.settings = { html: html, save: save, spaceRowsHTML: spaceRowsHTML };
})(window.App);
