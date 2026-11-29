/* Sliding pill under the active tab. Re-measures on resize and route change. */
(function (App) {
  'use strict';

  var glider = null;

  function ensure() {
    if (glider) return glider;
    var nav = document.getElementById('nav');
    if (!nav) return null;
    glider = document.createElement('span');
    glider.id = 'glider';
    nav.appendChild(glider);
    return glider;
  }

  function move() {
    var g = ensure();
    if (!g) return;
    var on = document.querySelector('#nav .pill.on');
    if (!on) { g.style.opacity = '0'; return; }
    var a = on.getBoundingClientRect();
    var b = g.parentElement.getBoundingClientRect();
    g.style.width = a.width + 'px';
    g.style.transform = 'translateX(' + (a.left - b.left) + 'px)';
    g.classList.add('ready');
  }

  window.addEventListener('resize', move);
  App.glider = { move: move };
})(window.App);
