/* Calendar page: month grid, week columns and the selected-day panel. */
(function (App) {
  'use strict';

  var C = App.core;
  var S = App.store;
  var R = App.router;

  function chipHTML(ev) {
    var isTask = ev.kind === 'task';
    var cls = 'chip ' + (isTask ? 'task' + (ev.priority === 'high' ? ' high' : '') : 'item');

    return (
      '<div class="' + cls + '" draggable="true" role="button" tabindex="0" data-action="open-event" ' +
      'data-kind="' + ev.kind + '" data-id="' + C.esc(ev.id) + '" ' +
      'data-drag="' + ev.kind + ':' + C.esc(ev.id) + '" ' +
      'title="' + C.esc(ev.title + ' — ' + ev.meta) + ' · drag to another day">' +
      '<span class="chip-time">' + C.fmtTime(ev.date) + '</span>' +
      '<span class="chip-title">' + C.esc(ev.title) + '</span>' +
      (isTask
        ? '<span class="chip-tick" data-action="toggle-task" data-id="' + C.esc(ev.id) + '" title="Mark done">✓</span>'
        : '') +
      '</div>'
    );
  }

  function headHTML() {
    var v = App.viewState;
    var unit = v.calMode === 'week' ? 'week' : 'month';
    return (
      '<div class="page-head">' +
      '<div><h1>Calendar</h1><p class="muted">Open tasks and item dates. Click a day for the full list; drag a chip to move it.</p></div>' +
      '<div class="cal-nav">' +
      '<div class="cal-modes">' +
      '<button class="filter' + (v.calMode === 'month' ? ' active' : '') +
      '" data-action="cal-mode" data-mode="month">Month</button>' +
      '<button class="filter' + (v.calMode === 'week' ? ' active' : '') +
      '" data-action="cal-mode" data-mode="week">Week</button>' +
      '</div>' +
      '<button class="btn ghost sq" data-action="cal-prev" title="Previous ' + unit + '">‹</button>' +
      '<button class="btn ghost" data-action="cal-today">Today</button>' +
      '<button class="btn ghost sq" data-action="cal-next" title="Next ' + unit + '">›</button>' +
      '<button class="btn primary" data-action="add-task">+ New task</button>' +
      '</div>' +
      '</div>'
    );
  }

  function legendHTML() {
    return (
      '<div class="legend">' +
      '<span class="legend-item"><i class="dot item"></i>Item date &amp; time</span>' +
      '<span class="legend-item"><i class="dot task"></i>Open task</span>' +
      '<span class="legend-hint">Completed tasks leave the calendar automatically.</span>' +
      '</div>'
    );
  }

  function weekTitle(start) {
    var end = C.addDays(start, 6);
    var left = C.MONTHS[start.getMonth()].slice(0, 3) + ' ' + start.getDate();
    var rightMonth = start.getMonth() === end.getMonth() ? '' : C.MONTHS[end.getMonth()].slice(0, 3) + ' ';
    return left + ' – ' + rightMonth + end.getDate() + ', ' + end.getFullYear();
  }

  function monthHTML(byDay) {
    var v = App.viewState;
    var year = v.cursor.getFullYear();
    var month = v.cursor.getMonth();
    var today = new Date();
    var first = new Date(year, month, 1);
    var offset = (first.getDay() - C.weekStartsOn() + 7) % 7;
    var gridStart = new Date(year, month, 1 - offset);

    var cells = [];
    for (var i = 0; i < 42; i++) {
      var d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      var key = C.dateKey(d);
      var list = byDay[key] || [];

      cells.push(
        '<div class="cal-cell pickable' + (d.getMonth() !== month ? ' outside' : '') +
        (C.isSameDay(d, today) ? ' today' : '') + (v.calDay === key ? ' selected' : '') +
        '" data-action="cal-pick-day" data-date="' + key + '">' +
        '<div class="cal-cell-head"><span class="cal-num">' + d.getDate() + '</span>' +
        '<button class="cal-add" data-action="add-task" data-date="' + key + '" title="Add a task on this day">+</button>' +
        '</div>' +
        '<div class="cal-events">' + list.map(chipHTML).join('') + '</div>' +
        '</div>'
      );
    }

    return (
      headHTML() +
      '<div class="cal-title">' + C.MONTHS[month] + ' ' + year + '</div>' +
      '<div class="cal-grid">' +
      C.weekdayLabels().map(function (w) { return '<div class="cal-dow">' + w + '</div>'; }).join('') +
      cells.join('') +
      '</div>' +
      dayPanelHTML(byDay) +
      legendHTML()
    );
  }

  function weekHTML(byDay) {
    var v = App.viewState;
    var start = C.startOfWeek(v.cursor);
    var today = new Date();
    var cols = [];

    for (var i = 0; i < 7; i++) {
      var d = C.addDays(start, i);
      var key = C.dateKey(d);
      var list = byDay[key] || [];
      var taskCount = list.filter(function (ev) { return ev.kind === 'task'; }).length;
      var itemCount = list.length - taskCount;

      var counts = list.length
        ? taskCount + ' task' + (taskCount === 1 ? '' : 's') +
          (itemCount ? ' · ' + itemCount + ' date' + (itemCount === 1 ? '' : 's') : '')
        : 'nothing';

      cols.push(
        '<div class="week-col' + (C.isSameDay(d, today) ? ' today' : '') +
        (v.calDay === key ? ' selected' : '') +
        '" data-action="cal-pick-day" data-date="' + key + '">' +
        '<div class="week-head">' +
        '<span class="week-dow">' + C.WEEKDAYS[d.getDay()] + '</span>' +
        '<span class="week-date">' + C.MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getDate() + '</span>' +
        '<button class="cal-add" data-action="add-task" data-date="' + key + '" title="Add a task on this day">+</button>' +
        '</div>' +
        '<div class="week-count">' + counts + '</div>' +
        '<div class="week-events">' + list.map(chipHTML).join('') + '</div>' +
        '</div>'
      );
    }

    return (
      headHTML() +
      '<div class="cal-title">Week of ' + weekTitle(start) + '</div>' +
      '<div class="week-scroll"><div class="week-grid">' + cols.join('') + '</div></div>' +
      dayPanelHTML(byDay) +
      legendHTML()
    );
  }

  function dayRowHTML(ev) {
    var linked = ev.kind === 'task' && ev.itemId ? S.findItem(ev.itemId) : null;
    return (
      '<div class="day-row">' +
      '<span class="day-time">' + C.fmtTime(ev.date) + '</span>' +
      '<div class="day-main">' +
      '<button class="day-title" data-action="open-event" data-kind="' + ev.kind +
      '" data-id="' + C.esc(ev.id) + '">' + C.esc(ev.title) + '</button>' +
      '<span class="day-meta">' + C.esc(linked ? linked.title : ev.meta) + '</span>' +
      '</div>' +
      (ev.kind === 'task'
        ? '<button class="icon-btn" data-action="toggle-task" data-id="' + C.esc(ev.id) +
          '" title="Mark done — it leaves the calendar">✓</button>'
        : '') +
      '</div>'
    );
  }

  function dayPanelHTML(byDay) {
    var v = App.viewState;
    if (!v.calDay) return '';

    var list = byDay[v.calDay] || [];
    var tasks = list.filter(function (ev) { return ev.kind === 'task'; });
    var items = list.filter(function (ev) { return ev.kind === 'item'; });

    var summary = list.length
      ? tasks.length + ' task' + (tasks.length === 1 ? '' : 's') + ' · ' +
        items.length + ' item date' + (items.length === 1 ? '' : 's')
      : 'nothing scheduled';

    var body =
      (tasks.length
        ? '<div class="day-group">' +
          '<div class="day-group-head"><span class="lbl">Tasks</span><span class="hint">' +
          tasks.length + '</span></div>' + tasks.map(dayRowHTML).join('') + '</div>'
        : '') +
      (items.length
        ? '<div class="day-group">' +
          '<div class="day-group-head"><span class="lbl">Item dates</span><span class="hint">' +
          items.length + '</span></div>' + items.map(dayRowHTML).join('') + '</div>'
        : '');

    var agendaHref = R.href('/agenda/' + encodeURIComponent(v.calDay));

    return (
      '<div class="day-panel">' +
      '<div class="day-panel-head">' +
      '<div><strong>' + C.esc(C.dayTitle(v.calDay)) + '</strong>' +
      '<span class="muted sm"> ' + C.esc(summary) + '</span></div>' +
      '<div class="cal-nav">' +
      '<a class="btn ghost sm" href="' + C.esc(agendaHref) + '" data-route="/agenda/' +
      C.esc(v.calDay) + '">Agenda / print</a>' +
      '<button class="btn ghost sm" data-action="add-task" data-date="' + C.esc(v.calDay) + '">+ Task</button>' +
      '<button class="icon-btn" data-action="cal-clear-day" title="Close day view">✕</button>' +
      '</div>' +
      '</div>' +
      (body || '<p class="empty-inline">Nothing scheduled. Use “+ Task” to add something.</p>') +
      '</div>'
    );
  }

  function html() {
    var byDay = S.eventsByDay();
    return App.viewState.calMode === 'week' ? weekHTML(byDay) : monthHTML(byDay);
  }

  App.views = App.views || {};
  App.views.calendar = { html: html, chipHTML: chipHTML, dayRowHTML: dayRowHTML };
})(window.App);
