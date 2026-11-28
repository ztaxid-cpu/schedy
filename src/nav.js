/* Sidebar: space list plus the app's pages, all as real links. */
(function (App) {
  'use strict';

  var C = App.core;
  var R = App.router;

  function link(path, label, count, icon, extraClass) {
    var path2 = R.currentPath();
    var active = path === '/'
      ? path2 === '/'
      : path2 === path || path2.indexOf(path + '/') === 0;

    return (
      '<a class="nav-btn' + (extraClass || '') + (active ? ' active' : '') + '"' +
      ' href="' + C.esc(R.href(path)) + '" data-route="' + C.esc(path) + '">' +
      '<span class="nav-ico">' + icon + '</span>' +
      '<span class="nav-label">' + C.esc(label) + '</span>' +
      (count === '' ? '' : '<span class="nav-count">' + count + '</span>') +
      '</a>'
    );
  }

  function render() {
    var state = App.store.state;
    var path = R.currentPath();
    var html = link('/', 'All items', state.items.length, '▦');

    html += '<div class="nav-sep"><span class="lbl">Spaces</span></div>';
    state.spaces.forEach(function (space) {
      var count = state.items.filter(function (i) { return i.space === space.name; }).length;
      html += link('/spaces/' + encodeURIComponent(space.name), space.name, count, '▸');
    });

    html += '<div class="nav-sep"></div>';
    html += link('/tasks', 'Tasks', App.store.openTaskCount(), '✓');
    html += link('/calendar', 'Calendar', '', '▤');
    html += link('/agenda', 'Day agenda', '', '☰');
    html += link('/settings', 'Settings & backup', '', '⚙');

    if (path === '/' && App.viewState.space !== 'all') html = html; // space is chosen by the route

    document.getElementById('nav').innerHTML = html;

    var settingsLink = document.getElementById('settings-link');
    if (settingsLink) settingsLink.setAttribute('href', R.href('/settings'));
  }

  App.nav = { render: render };
})(window.App);
