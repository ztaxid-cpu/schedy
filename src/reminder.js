/* Upcoming-task banner and optional desktop notifications. */
(function (App) {
  'use strict';

  var C = App.core;
  var S = App.store;
  var notified = {};

  function notifyState() {
    try {
      if (typeof Notification === 'undefined') return 'unsupported';
      return Notification.permission;
    } catch (err) {
      return 'unsupported';
    }
  }

  function reminderTasks() {
    var now = Date.now();
    return S.state.tasks
      .filter(function (t) {
        if (t.done || !t.due) return false;
        var d = C.parseLocal(t.due);
        if (!d) return false;
        var diff = d.getTime() - now;
        return diff <= 60 * 60000 && diff >= -30 * 60000;
      })
      .sort(function (a, b) { return C.parseLocal(a.due) - C.parseLocal(b.due); });
  }

  function render() {
    var host = document.getElementById('reminder');
    if (!host) return;

    var list = reminderTasks();
    if (!list.length) {
      host.className = 'reminder hidden';
      host.innerHTML = '';
      return;
    }

    var next = list[0];
    var when = C.parseLocal(next.due);
    var mins = Math.round((when.getTime() - Date.now()) / 60000);
    var timing = mins <= 0 ? 'due now' : mins < 60 ? 'in ' + mins + ' min' : 'soon';
    var more = list.length > 1 ? ' · +' + (list.length - 1) + ' more' : '';

    host.className = 'reminder' + (mins <= 0 ? ' late' : '');
    host.innerHTML =
      '<span class="reminder-dot"></span>' +
      '<span class="reminder-text"><strong>' + C.esc(next.title) + '</strong> at ' + C.fmtTime(when) +
      ' · ' + timing + more + '</span>' +
      '<span class="reminder-actions">' +
      '<button class="btn ghost sm" data-action="reminder-open" data-id="' + C.esc(next.id) + '">Open</button>' +
      (notifyState() === 'default'
        ? '<button class="btn ghost sm" data-action="enable-alerts">Desktop alerts</button>'
        : '') +
      '</span>';
  }

  function fire(task) {
    try {
      if (notifyState() !== 'granted') return;
      var d = C.parseLocal(task.due);
      new Notification('Podio Lite — ' + task.title, {
        body: 'Due at ' + C.fmtTime(d) + (task.notes ? ' — ' + task.notes : ''),
        tag: task.id
      });
    } catch (err) {
      /* notifications unavailable in this context */
    }
  }

  function tick() {
    var now = Date.now();
    S.state.tasks.forEach(function (t) {
      if (t.done || !t.due) return;
      var d = C.parseLocal(t.due);
      if (!d) return;
      var diff = d.getTime() - now;
      var key = t.id + '@' + t.due;
      if (diff <= 5 * 60000 && diff > -60 * 60000 && !notified[key]) {
        notified[key] = true;
        fire(t);
      }
    });
    render();
  }

  App.reminder = {
    render: render,
    tick: tick,
    notifyState: notifyState
  };
})(window.App);
