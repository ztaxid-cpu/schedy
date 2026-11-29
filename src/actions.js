/* Event wiring: route links, action buttons, filters, file input, drag & drop. */
(function (App) {
  'use strict';

  var C = App.core;
  var S = App.store;
  var U = App.ui;
  var V = App.viewState;
  var M = App.modals;

  var dragging = null;

  // ---------------------------------------------------------------- accounts --
  function formError(form, message) {
    var box = form.querySelector('.auth-error');
    if (!box) return;
    box.textContent = message || '';
    box.hidden = !message;
  }

  function busy(form, on) {
    var button = form.querySelector('button[type="submit"]');
    if (!button) return;
    if (on) {
      if (!button.getAttribute('data-label')) button.setAttribute('data-label', button.textContent);
      button.disabled = true;
      button.textContent = 'Working…';
    } else {
      button.disabled = false;
      var label = button.getAttribute('data-label');
      if (label) button.textContent = label;
    }
  }

  async function handleLogin(form) {
    formError(form, '');
    var username = form.username.value.trim();
    var password = form.password.value;
    if (!username || !password) return formError(form, 'Enter your username and password.');

    busy(form, true);
    try {
      await App.auth.signIn(username, password);
      busy(form, false);
      V.loginUsername = '';
      await App.sync.start();
      var target = V.returnTo || '/';
      V.returnTo = '';
      App.router.navigate(target);
    } catch (err) {
      busy(form, false);
      formError(form, err.message || 'Could not sign in.');
    }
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

    if (!values.fullName) return formError(form, 'Enter your full name.');
    if (!values.username) return formError(form, 'Choose a username.');
    if (!values.password) return formError(form, 'Choose a password.');
    if (values.password !== values.passwordConfirm) return formError(form, 'The passwords do not match.');

    busy(form, true);
    try {
      var out = await App.auth.register(values);
      busy(form, false);
      V.registerValues = null;
      V.registerSteps = null;
      V.newRecovery = { code: out.recoveryCode, notice: out.notice || 'This code is shown only once.' };
      App.render();
      await App.sync.start();
    } catch (err) {
      busy(form, false);
      formError(form, err.message || 'Could not create the account.');
    }
  }

  async function handleRecover(form) {
    formError(form, '');
    var username = form.username.value.trim();
    var code = form.recoveryCode.value;
    if (!username || !code) return formError(form, 'Enter your username and recovery code.');

    busy(form, true);
    try {
      var out = await App.auth.recoverStart(username, code);
      busy(form, false);
      V.recover = { ticket: out.ticket, username: out.username || username };
      App.render();
    } catch (err) {
      busy(form, false);
      formError(form, err.message || 'Could not verify that code.');
    }
  }

  async function handleReset(form) {
    formError(form, '');
    var state = V.recover || {};
    var password = form.password.value;
    if (!password) return formError(form, 'Choose a new password.');
    if (password !== form.passwordConfirm.value) return formError(form, 'The passwords do not match.');

    busy(form, true);
    try {
      var out = await App.auth.recoverFinish(state.ticket, password, form.passwordConfirm.value);
      busy(form, false);
      V.recover = { code: out.recoveryCode, username: state.username };
      await App.sync.start();
      App.render();
    } catch (err) {
      busy(form, false);
      formError(form, err.message || 'Could not reset the password.');
    }
  }

  async function handlePasswordChange(form) {
    formError(form, '');
    if (!form.password.value) return formError(form, 'Choose a new password.');
    if (form.password.value !== form.passwordConfirm.value) return formError(form, 'The passwords do not match.');

    busy(form, true);
    try {
      await App.auth.changePassword(form.currentPassword.value, form.password.value, form.passwordConfirm.value);
      busy(form, false);
      form.reset();
      U.toast('Password updated');
    } catch (err) {
      busy(form, false);
      formError(form, err.message || 'Could not change the password.');
    }
  }

  function adminAccountName(userId) {
    var list = (App.views.admin && App.views.admin.accounts) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].userId === userId) return list[i].username;
    }
    return '';
  }

  async function handleAdminReset(form) {
    formError(form, '');
    var userId = form.getAttribute('data-id');
    var password = form.password.value;
    if (!password) return formError(form, 'Enter a temporary password.');

    busy(form, true);
    try {
      await App.backend.call('admin-users', { action: 'reset-password', userId: userId, password: password });
      busy(form, false);
      App.views.admin.panel = null;
      App.views.admin.message = 'Temporary password set. Share it with the user in person.';
      App.views.admin.accounts = null;
      App.views.admin.load();
    } catch (err) {
      busy(form, false);
      formError(form, err.message || 'Could not reset the password.');
    }
  }

  document.addEventListener('click', function (e) {
    var routeLink = e.target.closest ? e.target.closest('a[data-route]') : null;
    if (routeLink && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      App.router.navigate(routeLink.getAttribute('data-route'));
      return;
    }

    if (e.target.closest && e.target.closest('a[href]')) return; // tel:, mailto:, external links

    var trigger = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!trigger) {
      if (e.target.id === 'backdrop') U.closeModal();
      return;
    }

    var action = trigger.getAttribute('data-action');
    var id = trigger.getAttribute('data-id');

    switch (action) {
      case 'new-item':
        M.openItem(null);
        break;

      case 'open-item':
        M.openItem(id);
        break;

      case 'delete-item': {
        var item = S.findItem(M.ctx().id);
        if (!item) break;
        var itemIndex = S.state.items.indexOf(item);
        var snapshot = JSON.parse(JSON.stringify(item));
        var links = S.state.tasks
          .filter(function (t) { return t.itemId === item.id; })
          .map(function (t) { return t.id; });

        S.state.items.splice(itemIndex, 1);
        S.state.tasks.forEach(function (t) {
          if (t.itemId === item.id) t.itemId = '';
        });
        S.persist();
        U.closeModal();
        App.render();
        U.undoableToast('Item deleted', function () {
          S.state.items.splice(itemIndex, 0, snapshot);
          S.state.tasks.forEach(function (t) {
            if (links.indexOf(t.id) !== -1) t.itemId = snapshot.id;
          });
          S.persist();
          App.render();
          U.toast('Item restored');
        });
        break;
      }

      case 'add-field':
        M.addFieldRow(null);
        break;

      case 'add-suggested':
        M.addFieldRow({
          id: C.uid(),
          name: trigger.getAttribute('data-name'),
          type: trigger.getAttribute('data-type'),
          value: ''
        });
        trigger.remove();
        break;

      case 'remove-field': {
        var row = trigger.closest('.field-row');
        if (row) row.remove();
        var host = document.getElementById('field-rows');
        if (host && !host.querySelector('.field-row')) {
          host.innerHTML = '<p class="empty-inline">No fields yet — add the first one below.</p>';
        }
        break;
      }

      case 'add-log':
        M.addLog();
        break;

      case 'add-task':
        M.openTask(null, {
          due: trigger.getAttribute('data-date')
            ? trigger.getAttribute('data-date') + 'T' + (S.settings().defaultTaskTime || '09:00')
            : '',
          itemId: trigger.getAttribute('data-item') || ''
        });
        break;

      case 'add-task-for-item':
        M.openTask(null, { itemId: trigger.getAttribute('data-item') || id });
        break;

      case 'edit-task':
        M.openTask(id);
        break;

      case 'delete-task': {
        var task = S.findTask(id);
        if (!task) break;
        var taskIndex = S.state.tasks.indexOf(task);
        var taskSnapshot = JSON.parse(JSON.stringify(task));
        S.state.tasks.splice(taskIndex, 1);
        S.persist();
        App.render();
        U.undoableToast('Task deleted', function () {
          S.state.tasks.splice(Math.min(taskIndex, S.state.tasks.length), 0, taskSnapshot);
          S.persist();
          App.render();
          U.toast('Task restored');
        });
        break;
      }

      case 'toggle-task': {
        var result = App.taskOps.toggle(id);
        if (!result) break;
        App.render();
        if (result.done) {
          U.toast(
            result.nextKey
              ? 'Completed — next one on ' + C.keyLabel(C.dateKey(C.parseLocal(result.nextKey)))
              : 'Completed — moved to the Completed tab and off the calendar'
          );
        } else {
          U.toast('Reopened — back on the calendar');
        }
        break;
      }

      case 'filter':
        V.taskFilter = trigger.getAttribute('data-filter');
        App.render();
        break;

      case 'filter-tag':
        V.taskTag = trigger.getAttribute('data-tag');
        V.taskFilter = 'open';
        App.navigate('/tasks');
        break;

      case 'task-quick':
        V.taskQuick = trigger.getAttribute('data-quick');
        App.render();
        break;

      case 'cal-prev':
        V.cursor = V.calMode === 'week' ? C.addDays(V.cursor, -7) : C.addMonths(V.cursor, -1);
        App.render();
        break;

      case 'cal-next':
        V.cursor = V.calMode === 'week' ? C.addDays(V.cursor, 7) : C.addMonths(V.cursor, 1);
        App.render();
        break;

      case 'cal-today':
        V.cursor = new Date();
        V.calDay = C.dateKey(new Date());
        App.render();
        break;

      case 'cal-mode':
        V.calMode = trigger.getAttribute('data-mode');
        V.cursor = (V.calDay && C.parseLocal(V.calDay)) || new Date();
        App.render();
        break;

      case 'cal-pick-day': {
        var picked = trigger.getAttribute('data-date');
        V.calDay = V.calDay === picked ? '' : picked;
        App.render();
        break;
      }

      case 'cal-clear-day':
        V.calDay = '';
        App.render();
        break;

      case 'open-event':
        if (trigger.getAttribute('data-kind') === 'task') M.openTask(id);
        else M.openItem(id);
        break;

      case 'agenda-print':
        window.print();
        break;

      case 'agenda-copy': {
        var text = App.views.agenda.plainText();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(
            function () { U.toast('Agenda copied'); },
            function () { U.toast('Copy blocked — select the list and copy manually.'); }
          );
        } else {
          U.toast('Copy is not available in this browser.');
        }
        break;
      }

      case 'save-settings':
        if (App.views.settings.save()) {
          App.render();
          U.toast('Settings saved');
        }
        break;

      case 'add-space': {
        var input = document.getElementById('new-space');
        var name = input ? input.value.trim() : '';
        if (!name) {
          U.toast('Give the space a name.');
          break;
        }
        if (S.state.spaces.some(function (s) { return s.name.toLowerCase() === name.toLowerCase(); })) {
          U.toast('That space already exists.');
          break;
        }
        S.state.spaces.push({ id: C.uid(), name: name });
        S.persist();
        App.render();
        U.toast('Space added');
        break;
      }

      case 'delete-space': {
        if (S.state.spaces.length <= 1) {
          U.toast('Keep at least one space.');
          break;
        }
        var spaceIndex = -1;
        for (var i = 0; i < S.state.spaces.length; i++) {
          if (S.state.spaces[i].id === id) spaceIndex = i;
        }
        if (spaceIndex === -1) break;
        var removed = S.state.spaces[spaceIndex];
        var fallback = S.state.spaces[spaceIndex === 0 ? 1 : 0].name;
        S.state.items.forEach(function (it) {
          if (it.space === removed.name) it.space = fallback;
        });
        S.state.spaces.splice(spaceIndex, 1);
        if (V.space === removed.name) V.space = 'all';
        S.persist();
        App.render();
        U.toast('Space removed — its items moved to ' + fallback);
        break;
      }

      case 'export-json':
        App.backup.exportJSON();
        break;

      case 'import-json':
        App.backup.askFor('json');
        break;

      case 'export-csv':
        App.backup.exportItemsCSV();
        break;

      case 'import-csv':
        App.backup.askFor('csv');
        break;

      case 'enable-alerts': {
        if (App.reminder.notifyState() === 'unsupported') {
          U.toast('This browser has no desktop notifications.');
          break;
        }
        Notification.requestPermission().then(
          function (permission) {
            App.reminder.render();
            U.toast(permission === 'granted' ? 'Desktop alerts on' : 'Alerts were not allowed');
          },
          function () {
            U.toast('Alerts need the app served from a web address, not a file.');
          }
        );
        break;
      }

      case 'reminder-open':
        M.openTask(id);
        break;

      case 'logout':
        App.auth.logout().then(function () {
          V.newRecovery = null;
          V.recover = null;
          V.registerSteps = null;
          location.reload();
        });
        break;

      case 'copy-code': {
        var codeEl = document.getElementById('recovery-code') || document.querySelector('.code-block');
        var codeText = codeEl ? codeEl.textContent.trim() : '';
        if (!codeText) break;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(codeText).then(
            function () { U.toast('Code copied'); },
            function () { U.toast('Copy blocked — select the code and copy it manually.'); }
          );
        } else {
          U.toast('Copy is not available in this browser.');
        }
        break;
      }

      case 'code-saved':
        V.newRecovery = null;
        V.recover = null;
        V.registerSteps = null;
        if (App.auth.signedIn()) App.router.navigate('/');
        else App.router.navigate('/login');
        break;

      case 'recover-restart':
        V.recover = null;
        App.render();
        break;

      case 'admin-refresh':
        App.views.admin.accounts = null;
        App.views.admin.load();
        break;

      case 'admin-toggle': {
        var disableNow = trigger.getAttribute('data-disabled') === '0';
        trigger.disabled = true;
        App.backend
          .call('admin-users', { action: 'set-status', userId: id, disabled: disableNow })
          .then(function () {
            App.views.admin.message = disableNow ? 'Account disabled.' : 'Account reactivated.';
            App.views.admin.accounts = null;
            App.views.admin.load();
          })
          .catch(function (err) {
            trigger.disabled = false;
            U.toast(err.message || 'Could not update the account.');
          });
        break;
      }

      case 'admin-reset':
        App.views.admin.panel = { mode: 'reset', userId: id, username: adminAccountName(id) };
        App.render();
        break;

      case 'admin-code':
        trigger.disabled = true;
        App.backend
          .call('admin-users', { action: 'new-recovery-code', userId: id })
          .then(function (out) {
            App.views.admin.panel = { mode: 'code', userId: id, username: adminAccountName(id), code: out.recoveryCode };
            App.render();
          })
          .catch(function (err) {
            trigger.disabled = false;
            U.toast(err.message || 'Could not generate a code.');
          });
        break;

      case 'admin-cancel':
        App.views.admin.panel = null;
        App.render();
        break;

      case 'register-next': {
        var regForm = document.getElementById('register-form');
        if (regForm) App.views.register.next(regForm);
        break;
      }

      case 'register-back':
        App.views.register.back();
        break;

      case 'register-restart':
        App.views.register.restart();
        break;

      case 'undo':
        U.runUndo();
        break;

      case 'close-modal':
        U.closeModal();
        break;
    }
  });

  document.addEventListener('input', function (e) {
    var target = e.target;

    if (target.id === 'item-search') {
      V.query = target.value;
      var list = document.getElementById('item-list');
      if (list) list.innerHTML = App.views.items.listHTML();
    }

    if (target.id === 'task-search') {
      V.taskQuery = target.value;
      var sections = document.getElementById('task-sections');
      if (sections) sections.innerHTML = App.views.tasks.sectionsHTML();
    }

    if (target.classList.contains('field-options')) {
      var row = target.closest('.field-row');
      var select = row ? row.querySelector('.field-select') : null;
      if (select) {
        var previous = select.value;
        var options = target.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        select.innerHTML = M.selectOptionsHTML(options, previous);
      }
    }
  });

  document.addEventListener('change', function (e) {
    var target = e.target;

    if (target.id === 'file-input') {
      App.backup.handleFile(target.files && target.files[0]);
      target.value = '';
      return;
    }

    if (target.dataset && target.dataset.role === 'task-priority') {
      V.taskPriority = target.value;
      var hostA = document.getElementById('task-sections');
      if (hostA) hostA.innerHTML = App.views.tasks.sectionsHTML();
      return;
    }

    if (target.dataset && target.dataset.role === 'task-tag') {
      V.taskTag = target.value;
      var hostB = document.getElementById('task-sections');
      if (hostB) hostB.innerHTML = App.views.tasks.sectionsHTML();
      return;
    }

    if (target.classList.contains('field-type')) {
      var row = target.closest('.field-row');
      var valueHost = row.querySelector('.field-value');
      var optionsInput = row.querySelector('.field-options');
      var options = optionsInput
        ? optionsInput.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean)
        : [];
      valueHost.innerHTML = M.valueWidgetHTML(target.value, '', options);
    }
  });

  document.addEventListener('submit', function (e) {
    e.preventDefault();
    var form = e.target;
    if (form.id === 'item-form') M.saveItem(form);
    else if (form.id === 'task-form') M.saveTask(form);
    else if (form.id === 'login-form') handleLogin(form);
    else if (form.id === 'register-form') handleRegister(form);
    else if (form.id === 'recover-form') handleRecover(form);
    else if (form.id === 'reset-form') handleReset(form);
    else if (form.id === 'password-form') handlePasswordChange(form);
    else if (form.id === 'admin-reset-form') handleAdminReset(form);
  });

  document.addEventListener('dragstart', function (e) {
    var chip = e.target.closest ? e.target.closest('.chip[data-drag]') : null;
    if (!chip) return;
    dragging = chip.getAttribute('data-drag');
    try {
      e.dataTransfer.setData('text/plain', dragging);
      e.dataTransfer.effectAllowed = 'move';
    } catch (err) {
      /* some browsers restrict dataTransfer */
    }
    chip.classList.add('dragging');
  });

  document.addEventListener('dragover', function (e) {
    var zone = e.target.closest ? e.target.closest('.cal-cell[data-date], .week-col[data-date]') : null;
    if (!zone || !dragging) return;
    e.preventDefault();
    zone.classList.add('drop-hover');
  });

  document.addEventListener('dragleave', function (e) {
    var zone = e.target.closest ? e.target.closest('.cal-cell[data-date], .week-col[data-date]') : null;
    if (zone) zone.classList.remove('drop-hover');
  });

  document.addEventListener('drop', function (e) {
    var zone = e.target.closest ? e.target.closest('.cal-cell[data-date], .week-col[data-date]') : null;
    if (!zone || !dragging) return;
    e.preventDefault();
    var spec = dragging;
    dragging = null;
    var key = zone.getAttribute('data-date');
    zone.classList.remove('drop-hover');
    App.taskOps.moveEventToDate(spec, key);
    App.render();
  });

  document.addEventListener('dragend', function () {
    dragging = null;
    Array.prototype.forEach.call(document.querySelectorAll('.drop-hover'), function (el) {
      el.classList.remove('drop-hover');
    });
    Array.prototype.forEach.call(document.querySelectorAll('.chip.dragging'), function (el) {
      el.classList.remove('dragging');
    });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') U.closeModal();

    if (e.key === 'Enter' && e.target && e.target.classList) {
      if (e.target.classList.contains('item-card') || e.target.classList.contains('chip')) {
        e.target.click();
      }
    }

    if (e.key === 'Enter' && e.target && e.target.id === 'new-space') {
      e.preventDefault();
      var addBtn = document.querySelector('[data-action="add-space"]');
      if (addBtn) addBtn.click();
    }

    if (e.key === 'Enter' && e.target && e.target.id === 'log-text') {
      e.preventDefault();
      var logBtn = document.querySelector('[data-action="add-log"]');
      if (logBtn) logBtn.click();
    }
  });

  window.addEventListener('focus', function () {
    App.reminder.render();
  });
})(window.App);
