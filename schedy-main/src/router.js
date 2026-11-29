/* Router: clean URL paths with History API, hash routes when the page is
   opened straight from disk, and a query-path form used by the GitHub Pages
   404 fallback (?/tasks). */
(function (App) {
  'use strict';

  var routes = [];
  var onChange = null;
  var hashMode = location.protocol === 'file:';
  var base = detectBase();

  /** Base path of the deployment, e.g. "/" or "/my-repo/". */
  function detectBase() {
    var scripts = document.getElementsByTagName('script');
    for (var i = 0; i < scripts.length; i++) {
      var src = scripts[i].src || '';
      if (!src) continue;
      var path;
      try {
        path = new URL(src, location.href).pathname;
      } catch (err) {
        path = src;
      }
      var idx = path.indexOf('/src/');
      if (idx !== -1) return path.slice(0, idx + 1);
    }
    return '/';
  }

  function normalize(path) {
    if (!path || path === '/') return '/';
    var clean = '/' + String(path).replace(/^\/+/, '').replace(/\/+$/, '');
    return clean === '/' ? '/' : clean;
  }

  function currentPath() {
    if (hashMode) return normalize(location.hash.replace(/^#/, '') || '/');
    if (location.search.indexOf('?/') === 0) return normalize(location.search.slice(1));
    var path = location.pathname;
    if (base !== '/' && path.indexOf(base) === 0) path = path.slice(base.length - 1);
    return normalize(path);
  }

  /** A real href for a route path, usable for links and history. */
  function href(path) {
    var p = normalize(path);
    if (hashMode) return '#' + p;
    return base + (p === '/' ? '' : p.slice(1));
  }

  function match(path) {
    for (var i = 0; i < routes.length; i++) {
      var route = routes[i];
      if (route.path === path) return { route: route, params: {} };
      if (route.param) {
        var prefix = route.path.split('/:')[0];
        if (path.indexOf(prefix + '/') === 0) {
          var value = path.slice(prefix.length + 1);
          if (value && value.indexOf('/') === -1) {
            var params = {};
            params[route.param] = decodeURIComponent(value);
            return { route: route, params: params };
          }
        }
      }
    }
    return null;
  }

  function dispatch() {
    if (onChange) onChange(currentPath(), match(currentPath()));
  }

  function navigate(path, opts) {
    var target = normalize(path);
    if (hashMode) {
      if ((location.hash.replace(/^#/, '') || '/') === target) dispatch();
      else location.hash = target;
      return;
    }

    var url = href(target);
    if (currentPath() === target) {
      dispatch();
      return;
    }
    if (opts && opts.replace) history.replaceState({}, '', url);
    else history.pushState({}, '', url);
    dispatch();
  }

  function start(routeDefs, handler) {
    routes = routeDefs;
    onChange = handler;

    // A GitHub Pages 404 hit arrives as "/repo/?/tasks": restore the clean URL.
    if (!hashMode && location.search.indexOf('?/') === 0) {
      var wanted = normalize(location.search.slice(1));
      history.replaceState({}, '', href(wanted));
    }

    window.addEventListener('popstate', dispatch);
    window.addEventListener('hashchange', function () {
      if (hashMode) dispatch();
    });

    dispatch();
  }

  App.router = {
    start: start,
    navigate: navigate,
    href: href,
    currentPath: currentPath,
    normalize: normalize,
    match: match,
    base: function () { return base; },
    hashMode: function () { return hashMode; }
  };
})(window.App);
