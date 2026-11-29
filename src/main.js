/* Boot: routes, auth gate, render dispatch, theme/landing/chat boot. */
(function (App) {
  'use strict';

  var C = App.core, V = App.viewState;

  var routes = [
    { path: '/', view: 'items', space: 'all' },
    { path: '/spaces/:name', view: 'items', param: 'name' },
    { path: '/tasks', view: 'tasks' },
    { path: '/calendar', view: 'calendar' },
    { path: '/agenda', view: 'agenda' },
    { path: '/agenda/:date', view: 'agenda', param: 'date' },
    { path: '/chat', view: 'chat' },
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
      host.innerHTML = '<button class="pill" data-action="land-open-login">Sign in</button>';
      return;
    }
    host.innerHTML =
      '<div class="auth-line">Signed in as <strong>' + C.esc(App.auth.displayName()) + '</strong></div>' +
      '<button class="side-btn" data-action="logout">Sign out</button>';
    var line = document.getElementById('pfLine');
    if (line) line.textContent = App.auth.displayName() || 'Signed in to schedy';
  }

  function tracker() {
    var state = App.store.state;
    var open = state.tasks.filter(function (t) { return !t.done; });
    var total = state.tasks.length;
    var pct = total ? Math.round(((total - open.length) / total) * 100) : 0;
    var txt = document.getElementById('trTxt');
    var bar = document.getElementById('trBar');
    var up = document.getElementById('up');
    if (txt) txt.textContent = (total - open.length) + ' of ' + total + ' tasks done';
    if (bar) bar.style.width = pct + '%';
    if (up) {
      var next = open.filter(function (t) { return t.due; })
        .sort(function (a, b) { return C.parseLocal(a.due) - C.parseLocal(b.due); })
        .slice(0, 4);
      up.innerHTML = next.length
        ? next.map(function (t) {
            return '<div class="up" data-action="edit-task" data-id="' + C.esc(t.id) + '">' +
              '<span class="st" style="background:' + (t.priority === 'high' ? '#ff1a1a' : '#4b2de8') + '"></span>' +
              '<div><b>' + C.esc(t.title) + '</b><span class="mute">' + C.esc(C.fmtDateTime(t.due)) + '</span></div></div>';
          }).join('')
        : '<p class="mute">Nothing scheduled.</p>';
    }
  }

  function header() {
    var path = App.router.currentPath();
    var title = document.getElementById('title');
    if (!title) return;
    var state = App.store.state;
    if (path === '/') title.textContent = 'All items';
    else if (path.indexOf('/spaces/') === 0) title.textContent = decodeURIComponent(path.slice(8));
    else if (path === '/tasks') title.textContent = 'Tasks';
    else if (path === '/calendar') {
      title.textContent = App.viewState.calMode === 'week'
        ? 'Week of ' + C.fmtDayShort(C.dateKey(C.startOfWeek(App.viewState.cursor)))
        : C.MONTHS[App.viewState.cursor.getMonth()] + ' ' + App.viewState.cursor.getFullYear();
    } else if (path.indexOf('/agenda') === 0) title.textContent = 'Agenda · ' + C.keyLabel(App.viewState.agendaDay || C.dateKey(new Date()));
    else if (path === '/chat') title.textContent = 'Chat';
    else if (path === '/settings') title.textContent = 'Settings';
    else if (path === '/admin') title.textContent = 'Accounts';
    else title.textContent = '';
    var showCal = path === '/calendar';
    var hn = document.getElementById('hnav');
    if (hn) hn.style.display = showCal ? '' : 'none';
    void state;
  }

  function render() {
    var host = document.getElementById('view');
    if (!host) return; // Safety catch
    
    var path = App.router.currentPath();
    var found = App.router.match(path);
    var gated = App.backend.configured && !App.auth.signedIn();

    document.body.classList.toggle('auth-mode', !!(gated && ACCOUNT_ROUTES[path]));
    renderAccount();
    tracker();
    header();

    if (gated && !ACCOUNT_ROUTES[path]) {
      V.returnTo = path;
      App.router.navigate('/login', { replace: true });
      return;
    }
    var codeOnScreen = (V.newRecovery && V.newRecovery.code) || (V.recover && V.recover.code);
    if (App.backend.configured && App.auth.signedIn() && ACCOUNT_ROUTES[path] && !codeOnScreen) {
      App.router.navigate('/', { replace: true });
      return;
    }

    if (App.nav) App.nav.render();

    if (!found) {
      if (App.views && App.views.notFound) host.innerHTML = App.views.notFound.html();
      if (App.reminder) App.reminder.render();
      return;
    }
    if (found.route.view === 'items') V.space = found.route.space === 'all' ? 'all' : found.params.name;
    if (found.route.view === 'agenda') V.agendaDay = found.params.date || C.dateKey(new Date());

    if (App.views && App.views[found.route.view]) {
      host.innerHTML = App.views[found.route.view].html();
    } else {
      host.innerHTML = '<div class="empty-state"><strong>View missing</strong>Could not load the ' + found.route.view + ' view.</div>';
    }
    
    if (App.reminder) App.reminder.render();
    if (App.glider) App.glider.move();
  }

  App.render = render;
  App.navigate = function (p, o) { App.router.navigate(p, o); };
  App.defaultSpaceName = function () { return App.store.defaultSpaceName(); };

  async function boot() {
    try {
      // 1. Boot Auth
      if (App.auth && typeof App.auth.boot === 'function') {
        await App.auth.boot();
      }
      
      // 2. Load Sync & Chat
      if (App.backend && App.backend.configured && App.auth && App.auth.signedIn()) {
        if (App.sync && typeof App.sync.load === 'function') {
          await App.sync.load();
        }
        // Safely boot the chat
        if (App.chat && typeof App.chat.boot === 'function') {
          App.chat.boot();
        }
      }

      // 3. Start Router (This renders the page)
      App.router.start(routes, function () { render(); });
      
      // 4. Start Reminders
      if (App.reminder && typeof App.reminder.tick === 'function') {
        App.reminder.tick();
        setInterval(function () { App.reminder.tick(); }, 60000);
      }

    } catch (err) {
      console.error("Boot sequence error:", err);
    } finally {
      // 5. ALWAYS hide the loading screen, no matter what happens above
      var bootEl = document.getElementById('boot');
      if (bootEl) {
        setTimeout(function () { 
          bootEl.classList.add('out'); 
          setTimeout(function () { bootEl.remove(); }, 600); 
        }, 250);
      }
    }
  }

  boot();
})(window.App);
