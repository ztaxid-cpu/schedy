/* Boot: route table, auth gate, render dispatch and timers. */
(function (App) {
  'use strict';

  var C = App.core;
  var V = App.viewState;

  var routes = [
    { path: '/', view: 'items', space: 'all' },
    { path: '/spaces/:name', view: 'items', param: 'name' },
    { path: '/tasks', view: 'tasks' },
    { path: '/calendar', view: 'calendar' },
    { path: '/agenda', view: 'agenda' },
    { path: '/agenda/:date', view: 'agenda', param: 'date' },
    { path: '/settings', view: 'settings' },
    { path: '/login', view: 'login' },
    { path: '/register', view: 'register' },
    { path: '/recover', view: 'recover' },
    { path: '/admin', view: 'admin' }
  ];

  var ACCOUNT_ROUTES = { '/login': 1, '/register': 1, '/recover': 1 };

  function renderAccount() {
    var host = document.getElementById('account');
    if (!host) return;
    if (!App.backend.configured || !App.auth.signedIn()) {
      host.innerHTML = '';
      return;
    }
    host.innerHTML =
      '<div class="auth-line">Signed in as <strong>' +
      C.esc(App.auth.displayName() || 'your account') +
      '</strong></div>' +
      '<button class="side-btn" data-action="logout">Sign out</button>';
  }

  function render() {
    var host = document.getElementById('view');
    var path = App.router.currentPath();
    var found = App.router.match(path);
    var gated = App.backend.configured && !App.auth.signedIn();

    document.body.classList.toggle('auth-mode', !!(gated && ACCOUNT_ROUTES[path]));
    renderAccount();

    // Leaving /register resets the carousel so a fresh visit starts at step 1.
    if (path !== '/register') V.registerSteps = null;

    // Signed out: only the account screens are reachable.
    if (gated && !ACCOUNT_ROUTES[path]) {
      V.returnTo = path;
      App.router.navigate('/login', { replace: true });
      return;
    }

    // Signed in: the account screens bounce back, unless a recovery code is
    // still on screen (it is shown exactly once).
    var codeOnScreen =
      (V.newRecovery && V.newRecovery.code) || (V.recover && V.recover.code);
    if (App.backend.configured && App.auth.signedIn() && ACCOUNT_ROUTES[path] && !codeOnScreen) {
      App.router.navigate('/', { replace: true });
      return;
    }

    App.nav.render();

    if (!found) {
      host.innerHTML = App.views.notFound.html();
      App.reminder.render();
      return;
    }

    if (found.route.view === 'items') {
      V.space = found.route.space === 'all' ? 'all' : found.params.name;
    }
    if (found.route.view === 'agenda') {
      V.agendaDay = found.params.date || C.dateKey(new Date());
    }

    host.innerHTML = App.views[found.route.view].html();
    App.reminder.render();
  }

  App.render = render;
  App.navigate = function (path, opts) {
    App.router.navigate(path, opts);
  };
  App.defaultSpaceName = function () {
    return App.store.defaultSpaceName();
  };

  async function boot() {
    await App.auth.boot();

    if (App.backend.configured && App.auth.signedIn()) {
      await App.sync.load();
    }

    App.router.start(routes, function () {
      render();
    });

    App.reminder.tick();
    setInterval(function () {
      App.reminder.tick();
    }, 60000);
  }

  boot();
})(window.App);
