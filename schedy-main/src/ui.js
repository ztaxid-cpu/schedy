/* Toasts (with undo) and the modal shell — same API as Podio Lite. */
(function (App) {
  'use strict';

  var toastTimer = null;
  var pendingUndo = null;

  function toast(message) { showToast(message, false); }
  function undoableToast(message, undoFn) { pendingUndo = undoFn; showToast(message, true); }

  function showToast(message, withUndo) {
    var el = document.getElementById('toast');
    el.innerHTML = App.core.esc(message) +
      (withUndo ? ' <button class="toast-btn" data-action="undo">Undo</button>' : '');
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('show');
      pendingUndo = null;
    }, withUndo ? 6000 : 2600);
  }

  function runUndo() {
    if (!pendingUndo) return;
    var fn = pendingUndo;
    pendingUndo = null;
    var el = document.getElementById('toast');
    if (el) el.classList.remove('show');
    fn();
  }

  function openModal(html) {
    document.getElementById('modal').innerHTML = html;
    var backdrop = document.getElementById('backdrop');
    backdrop.classList.remove('hidden');
    backdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    var backdrop = document.getElementById('backdrop');
    backdrop.classList.add('hidden');
    backdrop.setAttribute('aria-hidden', 'true');
    document.getElementById('modal').innerHTML = '';
    document.body.style.overflow = '';
    if (App.modals) App.modals.reset();
  }

  App.ui = { toast: toast, undoableToast: undoableToast, runUndo: runUndo, openModal: openModal, closeModal: closeModal };
})(window.App);
