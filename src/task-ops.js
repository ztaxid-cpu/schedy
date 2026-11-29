/* Task operations: completing (with recurrence) and moving events between days. */
(function (App) {
  'use strict';

  var C = App.core;
  var S = App.store;
  var U = App.ui;

  function nextDue(dueValue, repeat) {
    var d = C.parseLocal(dueValue);
    if (!d) return '';
    var h = d.getHours();
    var m = d.getMinutes();
    if (repeat === 'daily') return C.isoLocal(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, h, m));
    if (repeat === 'weekly') return C.isoLocal(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7, h, m));
    if (repeat === 'monthly') {
      return C.isoLocal(new Date(d.getFullYear(), d.getMonth() + 1, d.getDate(), h, m));
    }
    return '';
  }

  /** Complete or reopen a task. Returns { done, nextKey } for the toast. */
  function toggle(id) {
    var task = S.findTask(id);
    if (!task) return null;

    task.done = !task.done;
    var nextKey = '';

    if (task.done) {
      task.completedAt = Date.now();
      if (task.repeat && task.repeat !== 'none' && task.due) {
        nextKey = nextDue(task.due, task.repeat);
        if (nextKey) {
          S.state.tasks.unshift({
            id: C.uid(),
            title: task.title,
            due: nextKey,
            notes: task.notes || '',
            itemId: task.itemId || '',
            done: false,
            priority: task.priority || 'normal',
            tags: (task.tags || []).slice(),
            repeat: task.repeat
          });
        }
      }
    } else {
      delete task.completedAt;
    }

    S.persist();
    return { done: task.done, nextKey: nextKey };
  }

  /** Move a task or item date to another day, keeping its time of day. */
  function moveEventToDate(spec, key) {
    var parts = String(spec).split(':');
    var kind = parts[0];
    var id = parts.slice(1).join(':');
    var time = S.settings().defaultTaskTime || '09:00';

    if (kind === 'task') {
      var task = S.findTask(id);
      if (!task) return;
      var old = C.parseLocal(task.due);
      if (old) time = C.pad(old.getHours()) + ':' + C.pad(old.getMinutes());
      task.due = key + 'T' + time;
      S.persist();
      U.toast('Moved to ' + C.keyLabel(key));
      return;
    }

    var item = S.findItem(id);
    if (!item) return;
    var field = (item.fields || []).filter(function (f) {
      return f.type === 'datetime' && f.value;
    })[0];
    if (!field) {
      U.toast('Add a “Date & time” field to that item first.');
      return;
    }
    var od = C.parseLocal(field.value);
    field.value = key + 'T' + (od ? C.pad(od.getHours()) + ':' + C.pad(od.getMinutes()) : time);
    S.persist();
    U.toast('Moved to ' + C.keyLabel(key));
  }

  App.taskOps = {
    nextDue: nextDue,
    toggle: toggle,
    moveEventToDate: moveEventToDate
  };
})(window.App);
