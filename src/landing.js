/* Mesh-gradient landing overlay with auth iframes (?/register and ?/login). */
(function (App) {
  'use strict';

  var root = null, reg = null, log = null, mode = 'login';

  function wire() {
    // The overlay's iframes load the app itself; never build another landing
    // inside one of those frames (otherwise they recurse without end).
    if (window.self !== window.top) return;
    root = document.getElementById('land');
    reg = document.getElementById('regf');
    log = document.getElementById('logf');
    if (!root || !reg || !log) return;
    var base = App.router.base();
    reg.src = base + '?/register';
    log.src = base + '?/login';
    show('login');
  }

  function show(which) {
    mode = which;
    if (!reg || !log) return;
    reg.hidden = which !== 'register';
    log.hidden = which !== 'login';
    var sw = document.querySelector('[data-sw]');
    if (sw) sw.textContent = which === 'login' ? 'Create an account' : 'I already have one';
  }

  function open(which) {
    if (!root) wire();
    if (!root) return;
    root.hidden = false;
    requestAnimationFrame(function () {
      root.querySelector('.sm-o').classList.add('open');
    });
    show(which || 'login');
  }

  function close() {
    if (!root) return;
    root.querySelector('.sm-o').classList.remove('open');
    setTimeout(function () { root.hidden = true; }, 350);
  }

  App.landing = { open: open, close: close, show: show };
  document.addEventListener('DOMContentLoaded', wire);
})(window.App);
