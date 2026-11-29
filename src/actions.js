/* Delegated events: Podio Lite actions, plus Schedy chat/theme/landing. */
(function (App) {
  'use strict';

  var C = App.core, S = App.store, U = App.ui, V = App.viewState, M = App.modals;

  /* -------- account forms (unchanged contract from Podio Lite) -------- */
  function formError(form, msg) {
    var box = form.querySelector('.auth-error');
    if (!box) return;
    box.textContent = msg || '';
    box.hidden = !msg;
  }

  async function handleLogin(form) {
    formError(form, '');
    var username = form.username.value.trim();
    var password = form.password.value;
    if (!username || !password) return formError(form, 'Enter your username and password.');
    try {
      await App.auth.signIn(username, password);
      V.loginUsername = '';
      await App.sync.start();
      App.landing.close();
      App.router.navigate(V.returnTo || '/');
      V.returnTo = '';
    } catch (e) { formError(form, e.message || 'Could not sign in.'); }
  }

  async function handleRegister(form) {
    formError(form, '');
    var values = {
      fullName: form.fullName.value.trim(),
      username: form.username.value.trim(),
      password: form.password.value,
      passwordConfirm: form.passwordConfirm.value
    };
    V.registerValues = { fullName: values.fullName, username: values.username };
    if (values.password !== values.passwordConfirm) return formError(form, 'The passwords do not match.');
    try {
      var out = await App.auth.register(values);
      V.registerValues = null;
      V.newRecovery = { code: out.recoveryCode, notice: out.notice || 'Shown only once.' };
      await App.sync.start();
      App.render();
    } catch (e) { formError(form, e.message || 'Could not create the account.'); }
  }

  async function handleRecover(form) {
    var out = await App.auth.recoverStart(form.username.value.trim(), form.recoveryCode.value);
    V.recover = { ticket: out.ticket, username: out.username || form.username.value.trim() };
    App.render();
  }

  async function handleReset(form) {
    var out = await App.auth.recoverFinish(V.recover.ticket, form.password.value, form.passwordConfirm.value);
    V.recover = { code: out.recoveryCode, username: V.recover.username };
    await App.sync.start();
    App.render();
  }

  async function handlePasswordChange(form) {
    await App.auth.changePassword(form.currentPassword.value, form.password.value, form.passwordConfirm.value);
    form.reset();
    U.toast('Password updated');
  }

  async function handleAdminReset(form) {
    var userId = form.getAttribute('data-id');
    await App.backend.call('admin-users', { action: 'reset-password', userId: userId, password: form.password.value });
    App.views.admin.panel = null;
    App.views.admin.message = 'Temporary password set.';
    App.views.admin.accounts = null;
    App.views.admin.load();
  }

  document.addEventListener('click', function (e) {
    var routeLink = e.target.closest && e.target.closest('a[data-route]');
    if (routeLink && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      App.router.navigate(routeLink.getAttribute('data-route'));
      return;
    }
    if (e.target.closest && e.target.closest('a[href]')) return;

    var trigger = e.target.closest && e.target.closest('[data-action]');
    if (!trigger) {
      if (e.target.id === 'backdrop') U.closeModal();
      var thm = e.target.closest && e.target.closest('#thmBtn');
      if (thm) App.theme.toggle(e.clientX, e.clientY);
      return;
    }
    var action = trigger.getAttribute('data-action');
    var id = trigger.getAttribute('data-id');

    switch (action) {
      /* theme + landing */
      case 'toggle-theme': App.theme.toggle(e.clientX, e.clientY); break;
      case 'land-open-login': App.landing.open('login'); break;
      case 'land-open-register': App.landing.open('register'); break;
      case 'land-close': App.landing.close(); break;
      case 'land-switch': App.landing.show(document.getElementById('logf').hidden ? 'login' : 'register'); break;

      /* items */
      case 'new-item': M.openItem(null); break;
      case 'open-item': M.openItem(id); break;
      case 'delete-item': {
        var item = S.findItem(M.ctx().id); if (!item) break;
        var idx = S.state.items.indexOf(item);
        var snap = JSON.parse(JSON.stringify(item));
        var links = S.state.tasks.filter(function (t) { return t.itemId === item.id; }).map(function (t) { return t.id; });
        S.state.items.splice(idx, 1);
        S.state.tasks.forEach(function (t) { if (t.itemId === item.id) t.itemId = ''; });
        S.persist(); U.closeModal(); App.render();
        U.undoableToast('Item deleted', function () {
          S.state.items.splice(idx, 0, snap);
          S.state.tasks.forEach(function (t) { if (links.indexOf(t.id) !== -1) t.itemId = snap.id; });
          S.persist(); App.render(); U.toast('Item restored');
        });
        break;
      }
      case 'add-field': M.addFieldRow(null); break;
      case 'add-suggested':
        M.addFieldRow({ id: C.uid(), name: trigger.getAttribute('data-name'), type: trigger.getAttribute('data-type'), value: '' });
        trigger.remove(); break;
      case 'remove-field': {
        var row = trigger.closest('.field-row'); if (row) row.remove();
        var host = document.getElementById('field-rows');
        if (host && !host.querySelector('.field-row')) host.innerHTML = '<p class="empty-inline">No fields yet.</p>';
        break;
      }
      case 'add-log': M.addLog(); break;

      /* tasks */
      case 'add-task':
        M.openTask(null, {
          due: trigger.getAttribute('data-date')
            ? trigger.getAttribute('data-date') + 'T' + (S.settings().defaultTaskTime || '09:00') : '',
          itemId: trigger.getAttribute('data-item') || ''
        });
        break;
      case 'add-task-for-item': M.openTask(null, { itemId: trigger.getAttribute('data-item') || id }); break;
      case 'edit-task': M.openTask(id); break;
      case 'delete-task': {
        var task = S.findTask(id); if (!task) break;
        var ti = S.state.tasks.indexOf(task);
        var ts = JSON.parse(JSON.stringify(task));
        S.state.tasks.splice(ti, 1); S.persist(); App.render();
        U.undoableToast('Task deleted', function () {
          S.state.tasks.splice(Math.min(ti, S.state.tasks.length), 0, ts);
          S.persist(); App.render(); U.toast('Task restored');
        });
        break;
      }
      case 'toggle-task': {
        var r = App.taskOps.toggle(id); if (!r) break;
        App.render();
        U.toast(r.done ? 'Completed' : 'Reopened');
        break;
      }
      case 'filter': V.taskFilter = trigger.getAttribute('data-filter'); App.render(); break;
      case 'filter-tag': V.taskTag = trigger.getAttribute('data-tag'); V.taskFilter = 'open'; App.navigate('/tasks'); break;
      case 'task-quick': V.taskQuick = trigger.getAttribute('data-quick'); App.render(); break;

      /* calendar */
      case 'cal-prev': V.cursor = V.calMode === 'week' ? C.addDays(V.cursor, -7) : C.addMonths(V.cursor, -1); App.render(); break;
      case 'cal-next': V.cursor = V.calMode === 'week' ? C.addDays(V.cursor, 7) : C.addMonths(V.cursor, 1); App.render(); break;
      case 'cal-today': V.cursor = new Date(); V.calDay = C.dateKey(new Date()); App.render(); break;
      case 'cal-mode': V.calMode = trigger.getAttribute('data-mode'); V.cursor = (V.calDay && C.parseLocal(V.calDay)) || new Date(); App.render(); break;
      case 'cal-pick-day': { var p = trigger.getAttribute('data-date'); V.calDay = V.calDay === p ? '' : p; App.render(); break; }
      case 'cal-clear-day': V.calDay = ''; App.render(); break;
      case 'open-event':
        if (trigger.getAttribute('data-kind') === 'task') M.openTask(id); else M.openItem(id);
        break;

      /* agenda */
      case 'agenda-print': window.print(); break;
      case 'agenda-copy':
        var text = App.views.agenda.plainText();
        if (navigator.clipboard) navigator.clipboard.writeText(text).then(
          function () { U.toast('Agenda copied'); },
          function () { U.toast('Copy blocked.'); });
        else U.toast('Copy unavailable.');
        break;

      /* settings */
      case 'save-settings': if (App.views.settings.save()) { App.render(); U.toast('Settings saved'); } break;
      case 'add-space': {
        var input = document.getElementById('new-space');
        var name = input ? input.value.trim() : '';
        if (!name) { U.toast('Give the space a name.'); break; }
        if (S.state.spaces.some(function (s) { return s.name.toLowerCase() === name.toLowerCase(); })) {
          U.toast('That space exists.'); break;
        }
        S.state.spaces.push({ id: C.uid(), name: name }); S.persist(); App.render(); U.toast('Space added');
        break;
      }
      case 'delete-space': {
        if (S.state.spaces.length <= 1) { U.toast('Keep at least one space.'); break; }
        var i2 = -1;
        S.state.spaces.forEach(function (s, i) { if (s.id === id) i2 = i; });
        if (i2 === -1) break;
        var removed = S.state.spaces[i2];
        var fb = S.state.spaces[i2 === 0 ? 1 : 0].name;
        S.state.items.forEach(function (it) { if (it.space === removed.name) it.space = fb; });
        S.state.spaces.splice(i2, 1);
        if (V.space === removed.name) V.space = 'all';
        S.persist(); App.render(); U.toast('Space removed → ' + fb);
        break;
      }
      case 'export-json': App.backup.exportJSON(); break;
      case 'import-json': App.backup.askFor('json'); break;
      case 'export-csv': App.backup.exportItemsCSV(); break;
      case 'import-csv': App.backup.askFor('csv'); break;
      case 'enable-alerts': Notification.requestPermission().then(function () { App.reminder.render(); }); break;
      case 'reminder-open': M.openTask(id); break;

      /* auth screens */
      case 'logout':
        App.auth.logout().then(function () { V.newRecovery = null; V.recover = null; location.reload(); });
        break;
      case 'copy-code': {
        var el = document.getElementById('recovery-code') || document.querySelector('.code-block');
        var t = el ? el.textContent.trim() : '';
        if (t && navigator.clipboard) navigator.clipboard.writeText(t).then(
          function () { U.toast('Code copied'); },
          function () { U.toast('Copy blocked.'); });
        break;
      }
      case 'code-saved':
        V.newRecovery = null; V.recover = null;
        if (App.auth.signedIn()) App.router.navigate('/'); else App.router.navigate('/login');
        break;
      case 'recover-restart': V.recover = null; App.render(); break;
      case 'admin-refresh': App.views.admin.accounts = null; App.views.admin.load(); break;
      case 'admin-toggle': {
        var dis = trigger.getAttribute('data-disabled') === '0';
        trigger.disabled = true;
        App.backend.call('admin-users', { action: 'set-status', userId: id, disabled: dis }).then(function () {
          App.views.admin.message = dis ? 'Disabled.' : 'Reactivated.';
          App.views.admin.accounts = null; App.views.admin.load();
        }).catch(function (e) { trigger.disabled = false; U.toast(e.message || 'Failed.'); });
        break;
      }
      case 'admin-reset':
        App.views.admin.panel = { mode: 'reset', userId: id, username: (App.views.admin.accounts || []).filter(function (a) { return a.userId === id; }).map(function (a) { return a.username; })[0] || '' };
        App.render(); break;
      case 'admin-code':
        trigger.disabled = true;
        App.backend.call('admin-users', { action: 'new-recovery-code', userId: id }).then(function (out) {
          App.views.admin.panel = { mode: 'code', userId: id, username: (App.views.admin.accounts || []).filter(function (a) { return a.userId === id; }).map(function (a) { return a.username; })[0] || '', code: out.recoveryCode };
          App.render();
        }).catch(function (e) { trigger.disabled = false; U.toast(e.message || 'Failed.'); });
        break;
      case 'admin-cancel': App.views.admin.panel = null; App.render(); break;

      /* chat */
      case 'chat-send': {
        var field = document.getElementById('chat-input');
        var body = field ? field.value.trim() : '';
        if (!body) break;
        App.chat.send(body, { replyTo: V.chatReplyTo }).then(function () {
          if (field) field.value = '';
          V.chatReplyTo = null;
          App.views.chat.render();
        });
        break;
      }
      case 'chat-reply': V.chatReplyTo = id; App.views.chat.render(); break;
      case 'chat-cancel-reply': V.chatReplyTo = null; App.views.chat.render(); break;
      case 'chat-react': {
        var emoji = trigger.getAttribute('data-emoji');
        App.chat.react(id, emoji).then(function () { App.views.chat.render(); });
        break;
      }
      case 'chat-vote': {
        var opt = trigger.getAttribute('data-option');
        App.chat.vote(id, opt).then(function () { App.views.chat.render(); });
        break;
      }
      case 'chat-poll':
        App.views.chat.openPoll(); break;
      case 'chat-bg': {
        V.chatBg = trigger.getAttribute('data-bg');
        App.views.chat.render(); break;
      }

      case 'undo': U.runUndo(); break;
      case 'close-modal': U.closeModal(); break;
    }
  });

  /* Enter to send in chat, Ctrl+Enter newline */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') U.closeModal();
    if (e.target && e.target.id === 'chat-input') {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        var btn = document.querySelector('[data-action="chat-send"]');
        if (btn) btn.click();
      }
    }
    if (e.key === 'Enter' && e.target && e.target.classList &&
        (e.target.classList.contains('item-card') || e.target.classList.contains('chip'))) e.target.click();
    if (e.key === 'Enter' && e.target && e.target.id === 'new-space') {
      e.preventDefault();
      var b = document.querySelector('[data-action="add-space"]'); if (b) b.click();
    }
    if (e.key === 'Enter' && e.target && e.target.id === 'log-text') {
      e.preventDefault();
      var lb = document.querySelector('[data-action="add-log"]'); if (lb) lb.click();
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target.id === 'item-search') { V.query = e.target.value; var l = document.getElementById('item-list'); if (l) l.innerHTML = App.views.items.listHTML(); }
    if (e.target.id === 'task-search') { V.taskQuery = e.target.value; var s = document.getElementById('task-sections'); if (s) s.innerHTML = App.views.tasks.sectionsHTML(); }
    if (e.target.classList && e.target.classList.contains('field-options')) {
      var row = e.target.closest('.field-row');
      var sel = row ? row.querySelector('.field-select') : null;
      if (sel) {
        var prev = sel.value;
        var opts = e.target.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
        sel.innerHTML = M.selectOptionsHTML(opts, prev);
      }
    }
  });

  document.addEventListener('change', function (e) {
    if (e.target.id === 'file-input') { App.backup.handleFile(e.target.files && e.target.files[0]); e.target.value = ''; return; }
    if (e.target.dataset && e.target.dataset.role === 'task-priority') { V.taskPriority = e.target.value; var h = document.getElementById('task-sections'); if (h) h.innerHTML = App.views.tasks.sectionsHTML(); return; }
    if (e.target.dataset && e.target.dataset.role === 'task-tag') { V.taskTag = e.target.value; var h2 = document.getElementById('task-sections'); if (h2) h2.innerHTML = App.views.tasks.sectionsHTML(); return; }
    if (e.target.classList && e.target.classList.contains('field-type')) {
      var row = e.target.closest('.field-row');
      var vh = row.querySelector('.field-value');
      var oi = row.querySelector('.field-options');
      var os = oi ? oi.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean) : [];
      vh.innerHTML = M.valueWidgetHTML(e.target.value, '', os);
    }
  });

  document.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    if (f.id === 'item-form') M.saveItem(f);
    else if (f.id === 'task-form') M.saveTask(f);
    else if (f.id === 'login-form') handleLogin(f);
    else if (f.id === 'register-form') handleRegister(f);
    else if (f.id === 'recover-form') handleRecover(f);
    else if (f.id === 'reset-form') handleReset(f);
    else if (f.id === 'password-form') handlePasswordChange(f);
    else if (f.id === 'admin-reset-form') handleAdminReset(f);
  });

  /* drag & drop chips to days */
  var dragging = null;
  document.addEventListener('dragstart', function (e) {
    var chip = e.target.closest ? e.target.closest('.chip[data-drag]') : null;
    if (!chip) return;
    dragging = chip.getAttribute('data-drag');
    try { e.dataTransfer.setData('text/plain', dragging); e.dataTransfer.effectAllowed = 'move'; } catch (er) {}
    chip.classList.add('dragging');
  });
  document.addEventListener('dragover', function (e) {
    var zone = e.target.closest ? e.target.closest('.cal-cell[data-date], .week-col[data-date]') : null;
    if (!zone || !dragging) return;
    e.preventDefault(); zone.classList.add('drop-hover');
  });
  document.addEventListener('dragleave', function (e) {
    var zone = e.target.closest ? e.target.closest('.cal-cell[data-date], .week-col[data-date]') : null;
    if (zone) zone.classList.remove('drop-hover');
  });
  document.addEventListener('drop', function (e) {
    var zone = e.target.closest ? e.target.closest('.cal-cell[data-date], .week-col[data-date]') : null;
    if (!zone || !dragging) return;
    e.preventDefault();
    var spec = dragging; dragging = null;
    var key = zone.getAttribute('data-date');
    zone.classList.remove('drop-hover');
    App.taskOps.moveEventToDate(spec, key);
    App.render();
  });
  document.addEventListener('dragend', function () {
    dragging = null;
    document.querySelectorAll('.drop-hover').forEach(function (el) { el.classList.remove('drop-hover'); });
    document.querySelectorAll('.chip.dragging').forEach(function (el) { el.classList.remove('dragging'); });
  });

  window.addEventListener('focus', function () { App.reminder.render(); });
})(window.App);
