/* Schedy tabs: spaces + pages + chat. */
(function (App) {
  'use strict';

  var C = App.core, R = App.router;

  function link(path, label, active) {
    return '<a class="pill' + (active ? ' on' : '') + '" href="' + C.esc(R.href(path)) +
      '" data-route="' + C.esc(path) + '">' + C.esc(label) + '</a>';
  }

  function render() {
    var state = App.store.state;
    var path = R.currentPath();
    var html = '';

    html += link('/', 'All items', path === '/');
    state.spaces.forEach(function (space) {
      var p = '/spaces/' + encodeURIComponent(space.name);
      html += link(p, space.name, path === p);
    });

    html += link('/tasks', 'Tasks', path === '/tasks');
    html += link('/calendar', 'Calendar', path === '/calendar');
    html += link('/agenda', 'Agenda', path.indexOf('/agenda') === 0);
    html += link('/chat', 'Chat', path === '/chat');
    html += '<span class="push"></span>';
    html += link('/settings', 'Settings', path === '/settings');

    document.getElementById('nav').innerHTML = html;
    if (App.glider) App.glider.move();
  }

  App.nav = { render: render };
})(window.App);
