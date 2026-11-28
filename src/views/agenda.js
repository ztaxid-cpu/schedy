/* Day agenda: printable, copyable list for one day (/agenda and /agenda/:date). */
(function (App) {
  'use strict';

  var C = App.core;
  var S = App.store;
  var R = App.router;

  function dayKey() {
    return App.viewState.agendaDay || C.dateKey(new Date());
  }

  function events() {
    return S.eventsByDay()[dayKey()] || [];
  }

  function html() {
    var key = dayKey();
    var list = events();

    var rows = list.length
      ? list.map(function (ev) {
          var linked = ev.kind === 'task' && ev.itemId ? S.findItem(ev.itemId) : null;
          var task = ev.kind === 'task' ? S.findTask(ev.id) : null;
          return (
            '<div class="agenda-row">' +
            '<span class="agenda-time">' + C.fmtTime(ev.date) + '</span>' +
            '<span class="agenda-kind ' + ev.kind + '">' + (ev.kind === 'task' ? 'Task' : 'Item') + '</span>' +
            '<span class="agenda-main"><strong>' + C.esc(ev.title) + '</strong>' +
            (linked || ev.meta ? '<span class="day-meta">' + C.esc(linked ? linked.title : ev.meta) + '</span>' : '') +
            (task && task.notes ? '<span class="day-meta">' + C.esc(task.notes) + '</span>' : '') +
            '</span>' +
            '</div>'
          );
        }).join('')
      : '<p class="empty-inline">Nothing scheduled that day.</p>';

    return (
      '<div class="page-head">' +
      '<div><h1>Day agenda</h1><p class="muted">A clean list you can print or paste into a message.</p></div>' +
      '<div class="cal-nav">' +
      '<a class="btn ghost" href="' + C.esc(R.href('/agenda')) + '" data-route="/agenda">Today</a>' +
      '<button class="btn" data-action="agenda-copy">Copy list</button>' +
      '<button class="btn" data-action="agenda-print">Print</button>' +
      '<a class="btn primary" href="' + C.esc(R.href('/calendar')) + '" data-route="/calendar">Back to calendar</a>' +
      '</div>' +
      '</div>' +
      '<h2 class="agenda-title">' + C.esc(C.dayTitle(key)) + '</h2>' +
      '<div class="agenda-sheet">' + rows + '</div>' +
      '<p class="hint agenda-foot">Printed from Podio Lite · open tasks only</p>'
    );
  }

  function plainText() {
    var key = dayKey();
    var list = events();
    var lines = ['Agenda — ' + C.dayTitle(key)];
    if (!list.length) lines.push('(nothing scheduled)');
    list.forEach(function (ev) {
      var linked = ev.kind === 'task' && ev.itemId ? S.findItem(ev.itemId) : null;
      lines.push(
        C.fmtTime(ev.date) + '  ' + (ev.kind === 'task' ? 'Task' : 'Item') + '  ' + ev.title +
        (linked ? '  (' + linked.title + ')' : '')
      );
    });
    return lines.join('\n');
  }

  App.views = App.views || {};
  App.views.agenda = { html: html, plainText: plainText, dayKey: dayKey };
})(window.App);
