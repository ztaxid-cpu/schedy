/* Light/dark toggle with View Transitions ripple. Persists to schedy.theme. */
(function (App) {
  'use strict';

  var KEY = 'schedy.theme';

  function saved() {
    try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; }
  }

  function apply(mode) {
    document.documentElement.setAttribute('data-theme', mode === 'light' ? 'light' : 'dark');
    var btn = document.getElementById('thmBtn');
    if (btn) btn.textContent = mode === 'light' ? 'Dark' : 'Light';
  }

  function current() {
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }

  function toggle(x, y) {
    var next = current() === 'light' ? 'dark' : 'light';
    try { localStorage.setItem(KEY, next); } catch (e) {}
    var root = document.documentElement;
    root.style.setProperty('--rx', (x || window.innerWidth / 2) + 'px');
    root.style.setProperty('--ry', (y || window.innerHeight / 2) + 'px');
    root.style.setProperty('--rr', Math.max(window.innerWidth, window.innerHeight) * 1.2 + 'px');
    if (document.startViewTransition) {
      document.startViewTransition(function () { apply(next); });
    } else {
      apply(next);
    }
  }

  apply(saved() || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));

  App.theme = { toggle: toggle, apply: apply, current: current };
})(window.App);
