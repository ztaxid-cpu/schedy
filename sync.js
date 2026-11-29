/* Hosted mode only: build.mjs adds this script to the deployed page.
   It shows the sign-in gate, renders the signed-in user, loads this account's
   data from the server, and mirrors every local save to it. */
(function () {
  'use strict';

  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
  if (!window.App || !window.App.store || typeof window.App.render !== 'function') return;

  var API = '/api/state';
  var saveTimer = null;
  var gate = null;
  var hooked = false;

  function node(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function accountHost() {
    return document.getElementById('account');
  }

  function note(message) {
    var host = document.querySelector('.sidebar-foot');
    if (!host) return;
    var existing = host.querySelector('.sync-note');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    if (!message) return;
    host.appendChild(node('div', 'sync-note', message));
  }

  function renderUser(user) {
    var host = accountHost();
    if (!host) return;
    host.innerHTML = '';

    var card = node('div', 'auth-card');
    var line = node('div', 'auth-line');
    line.appendChild(document.createTextNode('Signed in as '));
    line.appendChild(node('strong', '', user.name || user.email || 'your account'));
    card.appendChild(line);

    var form = document.createElement('form');
    form.method = 'post';
    form.action = '/auth/freebuff/signout';
    var button = node('button', 'side-btn', 'Sign out');
    button.type = 'submit';
    form.appendChild(button);
    card.appendChild(form);

    host.appendChild(card);
  }

  function showGate() {
    if (gate) return;
    gate = node('div', 'gate');

    var card = node('div', 'gate-card');
    card.appendChild(node('span', 'brand-mark', ''));
    card.appendChild(node('h1', '', 'Podio Lite'));
    card.appendChild(
      node('p', 'muted', 'Sign in with Freebuff to open your items, tasks and calendar. Each account keeps its own data.')
    );

    var link = document.createElement('a');
    link.className = 'btn primary';
    link.href = '/auth/freebuff/signin?returnTo=' + encodeURIComponent(location.pathname);
    link.textContent = 'Sign in with Freebuff';
    card.appendChild(link);

    card.appendChild(node('p', 'hint', 'Sign in with Google, GitHub or Apple through Freebuff — no new password.'));
    gate.appendChild(card);
    document.body.appendChild(gate);
  }

  function hideGate() {
    if (gate && gate.parentNode) gate.parentNode.removeChild(gate);
    gate = null;
  }

  function save() {
    if (!window.App.store.state) return;
    fetch(API, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(window.App.store.state)
    })
      .then(function (res) {
        if (res.status === 401) {
          showGate();
          return;
        }
        if (!res.ok) throw new Error('save failed: ' + res.status);
        note('');
      })
      .catch(function () {
        note('Server unreachable — changes are kept in this browser for now.');
      });
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 700);
  }

  function hookSaves() {
    if (hooked) return;
    hooked = true;
    window.App.store.subscribe(scheduleSave);
  }

  function apply(payload) {
    hideGate();
    if (payload.user) renderUser(payload.user);

    if (payload.data && Array.isArray(payload.data.items) && Array.isArray(payload.data.tasks)) {
      var incoming = window.App.store.migrate(payload.data);
      window.App.store.replace(incoming);
      window.App.render();
    } else {
      // First visit for this account: publish what is already on this device.
      save();
    }
    hookSaves();
  }

  function boot() {
    fetch(API, { credentials: 'same-origin', cache: 'no-store' })
      .then(function (res) {
        if (res.status === 401) {
          showGate();
          return null;
        }
        if (!res.ok) throw new Error('load failed: ' + res.status);
        return res.json();
      })
      .then(function (payload) {
        if (payload) apply(payload);
      })
      .catch(function () {
        note('Server unreachable — the app is using this browser’s copy.');
      });
  }

  boot();
})();
