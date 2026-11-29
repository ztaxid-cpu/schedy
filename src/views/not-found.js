/* Unknown route. */
(function (App) {
  'use strict';

  var C = App.core;
  var R = App.router;

  function html() {
    return (
      '<div class="page-head"><div><h1>Page not found</h1>' +
      '<p class="muted">That address does not match a page in Podio Lite.</p></div></div>' +
      '<div class="empty-state"><strong>Nothing here</strong>' +
      'Try the items list, tasks, or the calendar.' +
      '<div class="row-actions" style="justify-content:center;margin-top:14px">' +
      '<a class="btn primary" href="' + C.esc(R.href('/')) + '" data-route="/">Go to items</a>' +
      '<a class="btn" href="' + C.esc(R.href('/tasks')) + '" data-route="/tasks">Tasks</a>' +
      '<a class="btn" href="' + C.esc(R.href('/calendar')) + '" data-route="/calendar">Calendar</a>' +
      '</div></div>'
    );
  }

  App.views = App.views || {};
  App.views.notFound = { html: html };
})(window.App);
