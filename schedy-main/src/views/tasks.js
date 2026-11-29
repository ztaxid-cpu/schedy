/* Tasks page: Open/Completed tabs, Podio-style sections, filters. */
(function (App) {
  'use strict';

  var C = App.core;
  var S = App.store;

  function taskBucket(task) {
    if (!task.due) return 'nodate';
    var d = C.parseLocal(task.due);
    if (!d) return 'nodate';
    var now = new Date();
    if (d.getTime() < now.getTime()) return 'overdue';
    if (C.isSameDay(d, now)) return 'today';
    return 'upcoming';
  }

  function matches(task) {
    var v = App.viewState;
    var q = v.taskQuery.trim().toLowerCase();
    if (q) {
      var hay = [task.title, task.notes || '', (task.tags || []).join(' ')].join(' ').toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    if (v.taskPriority !== 'all' && (task.priority || 'normal') !== v.taskPriority) return false;
    if (v.taskTag !== 'all' && (task.tags || []).indexOf(v.taskTag) === -1) return false;

    if (v.taskQuick !== 'all') {
      var bucket = taskBucket(task);
      if (v.taskQuick === 'overdue' && bucket !== 'overdue') return false;
      if (v.taskQuick === 'today' && bucket !== 'today') return false;
      if (v.taskQuick === 'week') {
        var d = C.parseLocal(task.due);
        if (!d) return false;
        var startToday = new Date();
        startToday.setHours(0, 0, 0, 0);
        if (d.getTime() < startToday.getTime() || d.getTime() > C.addDays(startToday, 7).getTime()) return false;
      }
    }
    return true;
  }

  function html() {
    var v = App.viewState;
    var openTasks = S.state.tasks.filter(function (t) { return !t.done; });
    var doneTasks = S.state.tasks.filter(function (t) { return t.done; });

    var tabs = [
      ['open', 'Open', openTasks.length],
      ['done', 'Completed', doneTasks.length]
    ]
      .map(function (t) {
        return '<button class="filter' + (v.taskFilter === t[0] ? ' active' : '') +
          '" data-action="filter" data-filter="' + t[0] + '">' + t[1] +
          ' <span class="tab-count">' + t[2] + '</span></button>';
      })
      .join('');

    var tagOptions = ['<option value="all">All tags</option>']
      .concat(S.allTags().map(function (tag) {
        return '<option value="' + C.esc(tag) + '"' + (v.taskTag === tag ? ' selected' : '') + '>' + C.esc(tag) + '</option>';
      }))
      .join('');

    var priorityOptions = [['all', 'Any priority']].concat(C.PRIORITIES)
      .map(function (p) {
        return '<option value="' + p[0] + '"' + (v.taskPriority === p[0] ? ' selected' : '') + '>' + p[1] + '</option>';
      })
      .join('');

    var quick = [
      ['all', 'Everything'],
      ['overdue', 'Overdue'],
      ['today', 'Today'],
      ['week', 'This week']
    ]
      .map(function (q) {
        return '<button class="filter' + (v.taskQuick === q[0] ? ' active' : '') +
          '" data-action="task-quick" data-quick="' + q[0] + '">' + q[1] + '</button>';
      })
      .join('');

    return (
      '<div class="page-head">' +
      '<div><h1>Tasks</h1><p class="muted">' + openTasks.length + ' open · ' + doneTasks.length +
      ' completed</p></div>' +
      '<button class="btn primary" data-action="add-task">+ New task</button>' +
      '</div>' +
      '<div class="filter-row">' + tabs + '</div>' +
      '<div class="task-filters">' +
      '<input id="task-search" class="input" placeholder="Search tasks, notes and tags…" value="' + C.esc(v.taskQuery) + '" />' +
      '<select class="input input-sm" data-role="task-priority">' + priorityOptions + '</select>' +
      '<select class="input input-sm" data-role="task-tag">' + tagOptions + '</select>' +
      '</div>' +
      '<div class="filter-row quick-row">' + quick + '</div>' +
      '<div id="task-sections">' + sectionsHTML() + '</div>'
    );
  }

  function sectionsHTML() {
    var v = App.viewState;
    var q = v.taskQuery.trim().toLowerCase();

    if (v.taskFilter === 'done') {
      var doneList = S.state.tasks
        .filter(function (t) { return t.done && matches(t); })
        .sort(function (a, b) { return (b.completedAt || 0) - (a.completedAt || 0); });
      return doneList.length
        ? sectionHTML('Completed', doneList, 'done')
        : '<div class="empty-state"><strong>Nothing completed' + (q ? ' matches' : ' yet') + '</strong>' +
          'Tick a task and it moves here — and disappears from the calendar.</div>';
    }

    var openList = S.state.tasks.filter(function (t) { return !t.done && matches(t); });
    var buckets = { overdue: [], today: [], upcoming: [], nodate: [] };
    openList.forEach(function (t) { buckets[taskBucket(t)].push(t); });

    var sections = [
      ['overdue', 'Due', 'danger'],
      ['today', 'Today', ''],
      ['upcoming', 'Upcoming', ''],
      ['nodate', 'No due date', '']
    ];

    var out = sections
      .map(function (s) {
        var list = buckets[s[0]].sort(function (a, b) {
          if (!a.due && !b.due) return 0;
          if (!a.due) return 1;
          if (!b.due) return -1;
          return C.parseLocal(a.due) - C.parseLocal(b.due);
        });
        return list.length ? sectionHTML(s[1], list, s[2]) : '';
      })
      .join('');

    if (!out) {
      return '<div class="empty-state"><strong>No tasks match</strong>' +
        'Try clearing the search or filters, or add a new task.</div>';
    }
    return out;
  }

  function sectionHTML(title, list, tone) {
    return (
      '<section class="task-section">' +
      '<div class="section-head">' +
      '<span class="lbl' + (tone ? ' ' + tone : '') + '">' + C.esc(title) + '</span>' +
      '<span class="hint">' + list.length + '</span>' +
      '</div>' +
      '<div class="task-list">' + list.map(rowHTML).join('') + '</div>' +
      '</section>'
    );
  }

  function rowHTML(task) {
    var item = task.itemId ? S.findItem(task.itemId) : null;
    var due = task.due ? C.parseLocal(task.due) : null;
    var overdue = !!(due && !task.done && due.getTime() < Date.now());
    var priority = task.priority || 'normal';

    var meta =
      (due
        ? '<span class="due">' + C.esc(C.fmtDateTime(task.due)) + (overdue ? ' · overdue' : '') + '</span>'
        : '<span class="due">No due date</span>') +
      (task.repeat && task.repeat !== 'none'
        ? '<span class="repeat" title="Repeats">↻ ' + C.esc(task.repeat) + '</span>'
        : '') +
      (item
        ? '<button class="chip-link" data-action="open-item" data-id="' + C.esc(item.id) + '">' + C.esc(item.title) + '</button>'
        : '') +
      (task.tags || []).map(function (tag) {
        return '<button class="tag-chip" data-action="filter-tag" data-tag="' + C.esc(tag) + '">#' + C.esc(tag) + '</button>';
      }).join('');

    return (
      '<div class="task prio-' + C.esc(priority) + (task.done ? ' done' : '') + (overdue ? ' overdue' : '') + '">' +
      '<button class="tick" data-action="toggle-task" data-id="' + C.esc(task.id) + '" title="Mark ' +
      (task.done ? 'not done' : 'done') + '">' + (task.done ? '✓' : '') + '</button>' +
      '<div class="task-main">' +
      '<div class="task-title">' + C.esc(task.title) +
      (priority !== 'normal' ? ' <span class="prio ' + C.esc(priority) + '">' + C.esc(priority) + '</span>' : '') +
      '</div>' +
      '<div class="task-meta">' + meta + '</div>' +
      (task.notes ? '<p class="task-notes">' + C.esc(task.notes) + '</p>' : '') +
      '</div>' +
      '<div class="task-actions">' +
      '<button class="icon-btn" data-action="edit-task" data-id="' + C.esc(task.id) + '" title="Edit task">✎</button>' +
      '<button class="icon-btn" data-action="delete-task" data-id="' + C.esc(task.id) + '" title="Delete task">🗑</button>' +
      '</div>' +
      '</div>'
    );
  }

  App.views = App.views || {};
  App.views.tasks = {
    html: html,
    sectionsHTML: sectionsHTML,
    taskBucket: taskBucket
  };
})(window.App);
