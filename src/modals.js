/* Item and task modals: fields, activity log, linked tasks, forms. */
(function (App) {
  'use strict';

  var C = App.core;
  var S = App.store;
  var U = App.ui;

  var modalCtx = null;

  function reset() {
    modalCtx = null;
  }

  function ctx() {
    return modalCtx || {};
  }

  /* ---- shared field widgets ---- */

  function selectOptionsHTML(options, value) {
    var head = '<option value=""' + (value ? '' : ' selected') + '>— choose —</option>';
    return head + (options || [])
      .map(function (o) {
        return '<option value="' + C.esc(o) + '"' + (String(value) === String(o) ? ' selected' : '') + '>' + C.esc(o) + '</option>';
      })
      .join('');
  }

  function valueWidgetHTML(type, value, options) {
    switch (type) {
      case 'textarea':
        return '<textarea class="input" rows="2" placeholder="Write the details…">' + C.esc(value) + '</textarea>';
      case 'number':
        return '<input class="input" type="number" step="any" value="' + C.esc(value) + '" placeholder="0" />';
      case 'phone':
        return '<input class="input" type="tel" value="' + C.esc(value) + '" placeholder="+1 (555) 010-0100" />';
      case 'email':
        return '<input class="input" type="email" value="' + C.esc(value) + '" placeholder="name@example.com" />';
      case 'datetime':
        return '<input class="input" type="datetime-local" value="' + C.esc(value) + '" />';
      case 'checkbox':
        return '<label class="check"><input type="checkbox" ' +
          (value === true || value === 'true' ? 'checked' : '') + ' /> Checked</label>';
      case 'select':
        return (
          '<input class="input field-options" placeholder="Options, comma separated" value="' +
          C.esc((options || []).join(', ')) + '" />' +
          '<select class="input field-select">' + selectOptionsHTML(options, value) + '</select>'
        );
      default:
        return '<input class="input" type="text" value="' + C.esc(value) + '" placeholder="…" />';
    }
  }

  function fieldRowHTML(field) {
    var type = field.type || 'text';
    var types = C.FIELD_TYPES.map(function (t) {
      return '<option value="' + t[0] + '"' + (type === t[0] ? ' selected' : '') + '>' + t[1] + '</option>';
    }).join('');

    return (
      '<div class="field-row" data-field-id="' + C.esc(field.id || C.uid()) + '">' +
      '<div class="field-row-head">' +
      '<input class="input field-name" placeholder="Field name (e.g. Call time)" value="' + C.esc(field.name || '') + '" />' +
      '<select class="input field-type">' + types + '</select>' +
      '<button type="button" class="icon-btn ghost" data-action="remove-field" title="Remove field">✕</button>' +
      '</div>' +
      '<div class="field-value">' + valueWidgetHTML(type, field.value, field.options) + '</div>' +
      '</div>'
    );
  }

  function addFieldRow(field) {
    var host = document.getElementById('field-rows');
    if (!host) return;

    var placeholder = host.querySelector('.empty-inline');
    if (placeholder) placeholder.remove();

    host.insertAdjacentHTML('beforeend', fieldRowHTML(field || { id: C.uid(), name: '', type: 'text', value: '' }));

    var row = host.lastElementChild;
    var nameInput = row.querySelector('.field-name');
    if (nameInput) nameInput.focus();
  }

  function fieldSuggestions() {
    var seen = {};
    var out = [];
    S.state.items.forEach(function (item) {
      (item.fields || []).forEach(function (f) {
        var key = (f.name || '').toLowerCase();
        if (!key || seen[key]) return;
        seen[key] = true;
        out.push({ name: f.name, type: f.type, options: f.options });
      });
    });
    return out;
  }

  function linkedTasksHTML(item) {
    var tasks = S.state.tasks.filter(function (t) { return t.itemId === item.id; });
    var rows = tasks.length
      ? '<div class="mini-tasks">' + tasks.map(function (t) {
          return '<div class="mini-task' + (t.done ? ' done' : '') + '"><span>' + C.esc(t.title) +
            '</span><span class="muted sm">' + (t.due ? C.esc(C.fmtDateTime(t.due)) : 'No due date') + '</span></div>';
        }).join('') + '</div>'
      : '<p class="empty-inline">No tasks linked yet.</p>';

    return (
      '<div class="section-head spaced">' +
      '<span class="lbl">Tasks on this item</span>' +
      '<button type="button" class="btn ghost sm" data-action="add-task-for-item" data-id="' + C.esc(item.id) + '">+ Task</button>' +
      '</div>' + rows
    );
  }

  function logHTML() {
    var entries = ctx().log || [];
    if (!entries.length) return '<p class="empty-inline" id="log-empty">No activity yet — log the first call.</p>';
    return entries
      .slice()
      .sort(function (a, b) { return b.at - a.at; })
      .map(function (entry) {
        var d = new Date(entry.at);
        return (
          '<div class="log-row">' +
          '<span class="log-when">' + C.esc(C.MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getDate() + ' · ' + C.fmtTime(d)) + '</span>' +
          '<span class="log-text">' + C.esc(entry.text) + '</span>' +
          '</div>'
        );
      })
      .join('');
  }

  function activityHTML() {
    return (
      '<div class="section-head spaced">' +
      '<span class="lbl">Activity</span><span class="hint">Called, no answer, follow-up…</span>' +
      '</div>' +
      '<div class="log-add">' +
      '<input id="log-text" class="input" placeholder="Log a call or note…" />' +
      '<button type="button" class="btn ghost sm" data-action="add-log">Log it</button>' +
      '</div>' +
      '<div class="log-list" id="log-list">' + logHTML() + '</div>'
    );
  }

  /* ---- item modal ---- */

  function openItem(itemId, opts) {
    opts = opts || {};
    var existing = itemId ? S.findItem(itemId) : null;
    var draft = existing || { id: C.uid(), title: opts.title || '', fields: [] };

    modalCtx = {
      kind: 'item',
      id: draft.id,
      isNew: !existing,
      log: existing ? (existing.log || []).slice() : []
    };

    var rows = (draft.fields || []).map(fieldRowHTML).join('');
    var suggestions = fieldSuggestions().filter(function (s) {
      return !(draft.fields || []).some(function (f) {
        return (f.name || '').toLowerCase() === (s.name || '').toLowerCase();
      });
    });

    var spaceOptions = S.state.spaces.map(function (space) {
      var current = existing ? existing.space : App.defaultSpaceName();
      return '<option value="' + C.esc(space.name) + '"' + (space.name === current ? ' selected' : '') + '>' +
        C.esc(space.name) + '</option>';
    }).join('');

    U.openModal(
      '<form id="item-form" class="modal-inner" autocomplete="off" novalidate>' +
      '<header class="modal-head">' +
      '<div><h2>' + (existing ? 'Edit item' : 'New item') + '</h2>' +
      '<p class="muted sm">Add the fields this call needs. “Date &amp; time” fields appear on the calendar.</p></div>' +
      '<button type="button" class="icon-btn" data-action="close-modal" title="Close">✕</button>' +
      '</header>' +
      '<div class="modal-body">' +
      '<div><label class="lbl" for="item-title">Title</label>' +
      '<input id="item-title" class="input input-lg" placeholder="e.g. Call Maria Santos" value="' + C.esc(draft.title) + '" /></div>' +
      '<div><label class="lbl" for="item-space">Space</label>' +
      '<select id="item-space" class="input">' + spaceOptions + '</select></div>' +
      '<div class="section-head"><span class="lbl">Fields</span><span class="hint">Phone, call time, notes, status…</span></div>' +
      '<div id="field-rows">' + (rows || '<p class="empty-inline">No fields yet — add the first one below.</p>') + '</div>' +
      '<div class="row-actions">' +
      '<button type="button" class="btn ghost sm" data-action="add-field">+ Add field</button>' +
      (suggestions.length
        ? '<div class="chips-row"><span class="hint">Reuse:</span>' +
          suggestions.map(function (s) {
            return '<button type="button" class="chip-add" data-action="add-suggested" data-name="' +
              C.esc(s.name) + '" data-type="' + C.esc(s.type) + '">' + C.esc(s.name) + '</button>';
          }).join('') + '</div>'
        : '') +
      '</div>' +
      (existing ? linkedTasksHTML(existing) : '') +
      activityHTML() +
      '</div>' +
      '<footer class="modal-foot">' +
      (existing ? '<button type="button" class="btn danger-text" data-action="delete-item">Delete item</button>' : '') +
      '<div class="spacer"></div>' +
      '<button type="button" class="btn" data-action="close-modal">Cancel</button>' +
      '<button type="submit" class="btn primary">' + (existing ? 'Save changes' : 'Create item') + '</button>' +
      '</footer>' +
      '</form>'
    );

    var titleInput = document.getElementById('item-title');
    if (titleInput) titleInput.focus();
  }

  function addLog() {
    if (!modalCtx) return;
    var input = document.getElementById('log-text');
    var text = input ? input.value.trim() : '';
    if (!text) {
      U.toast('Write the note first.');
      return;
    }
    modalCtx.log = modalCtx.log || [];
    modalCtx.log.push({ id: C.uid(), text: text, at: Date.now() });
    if (input) input.value = '';
    var list = document.getElementById('log-list');
    if (list) list.innerHTML = logHTML();
  }

  /* ---- task modal ---- */

  function openTask(taskId, prefill) {
    prefill = prefill || {};
    var existing = taskId ? S.findTask(taskId) : null;
    var draft = existing || {
      id: C.uid(),
      title: prefill.title || '',
      due: prefill.due || '',
      notes: '',
      itemId: prefill.itemId || '',
      done: false,
      priority: 'normal',
      tags: [],
      repeat: 'none'
    };

    modalCtx = { kind: 'task', id: draft.id, isNew: !existing };

    var itemOptions = '<option value="">— none —</option>' + S.state.items
      .map(function (i) {
        return '<option value="' + C.esc(i.id) + '"' + (i.id === draft.itemId ? ' selected' : '') + '>' +
          C.esc(i.title) + '</option>';
      })
      .join('');

    var priorityOptions = C.PRIORITIES.map(function (p) {
      return '<option value="' + p[0] + '"' + ((draft.priority || 'normal') === p[0] ? ' selected' : '') + '>' +
        p[1] + '</option>';
    }).join('');

    var repeatOptions = C.REPEATS.map(function (r) {
      return '<option value="' + r[0] + '"' + ((draft.repeat || 'none') === r[0] ? ' selected' : '') + '>' +
        r[1] + '</option>';
    }).join('');

    U.openModal(
      '<form id="task-form" class="modal-inner" autocomplete="off" novalidate>' +
      '<header class="modal-head">' +
      '<div><h2>' + (existing ? 'Edit task' : 'New task') + '</h2>' +
      '<p class="muted sm">Tasks with a due time also show on the calendar.</p></div>' +
      '<button type="button" class="icon-btn" data-action="close-modal" title="Close">✕</button>' +
      '</header>' +
      '<div class="modal-body">' +
      '<div><label class="lbl" for="task-title">Task</label>' +
      '<input id="task-title" class="input input-lg" placeholder="e.g. Call Maria back" value="' + C.esc(draft.title) + '" /></div>' +
      '<div><label class="lbl" for="task-due">Due date &amp; time</label>' +
      '<input id="task-due" class="input" type="datetime-local" value="' + C.esc(draft.due) + '" /></div>' +
      '<div class="form-row">' +
      '<div><label class="lbl" for="task-priority">Priority</label>' +
      '<select id="task-priority" class="input">' + priorityOptions + '</select></div>' +
      '<div><label class="lbl" for="task-repeat">Repeat</label>' +
      '<select id="task-repeat" class="input">' + repeatOptions + '</select></div>' +
      '</div>' +
      '<div><label class="lbl" for="task-tags">Tags</label>' +
      '<input id="task-tags" class="input" placeholder="proposal, urgent" value="' + C.esc((draft.tags || []).join(', ')) + '" /></div>' +
      '<div><label class="lbl" for="task-item">Linked item</label>' +
      '<select id="task-item" class="input">' + itemOptions + '</select></div>' +
      '<div><label class="lbl" for="task-notes">Details</label>' +
      '<textarea id="task-notes" class="input" rows="3" placeholder="Anything to remember…">' + C.esc(draft.notes) + '</textarea></div>' +
      '</div>' +
      '<footer class="modal-foot">' +
      '<div class="spacer"></div>' +
      '<button type="button" class="btn" data-action="close-modal">Cancel</button>' +
      '<button type="submit" class="btn primary">' + (existing ? 'Save changes' : 'Create task') + '</button>' +
      '</footer>' +
      '</form>'
    );

    var titleInput = document.getElementById('task-title');
    if (titleInput) titleInput.focus();
  }

  /* ---- saving ---- */

  function readFieldValue(row, type) {
    if (type === 'checkbox') {
      var box = row.querySelector('.field-value input[type="checkbox"]');
      return box ? box.checked : false;
    }
    if (type === 'select') {
      var sel = row.querySelector('.field-select');
      return sel ? sel.value : '';
    }
    var el = row.querySelector('.field-value input, .field-value textarea');
    return el ? el.value : '';
  }

  function collectFields(form) {
    var rows = form.querySelectorAll('.field-row');
    var fields = [];
    Array.prototype.forEach.call(rows, function (row) {
      var type = row.querySelector('.field-type').value;
      var name = row.querySelector('.field-name').value.trim() || 'Untitled field';
      var optionsInput = row.querySelector('.field-options');
      var field = {
        id: row.getAttribute('data-field-id') || C.uid(),
        name: name,
        type: type,
        value: readFieldValue(row, type)
      };
      if (type === 'select' && optionsInput) {
        field.options = optionsInput.value
          .split(',')
          .map(function (s) { return s.trim(); })
          .filter(Boolean);
      }
      fields.push(field);
    });
    return fields;
  }

  function saveItem(form) {
    var c = ctx();
    var titleInput = form.querySelector('#item-title');
    var title = titleInput.value.trim();
    if (!title) {
      U.toast('Give the item a title first.');
      titleInput.focus();
      return;
    }

    var fields = collectFields(form);
    var spaceInput = form.querySelector('#item-space');
    var space = spaceInput ? spaceInput.value : App.defaultSpaceName();

    if (c.isNew) {
      S.state.items.unshift({
        id: c.id,
        title: title,
        space: space,
        fields: fields,
        log: c.log || [],
        createdAt: Date.now()
      });
      U.toast('Item created');
    } else {
      var item = S.findItem(c.id);
      if (item) {
        item.title = title;
        item.space = space;
        item.fields = fields;
        item.log = c.log || [];
      }
      U.toast('Item saved');
    }

    S.persist();
    U.closeModal();
    App.render();
  }

  function saveTask(form) {
    var c = ctx();
    var titleInput = form.querySelector('#task-title');
    var title = titleInput.value.trim();
    if (!title) {
      U.toast('Give the task a title first.');
      titleInput.focus();
      return;
    }

    var tags = form
      .querySelector('#task-tags')
      .value.split(',')
      .map(function (t) { return t.trim().replace(/^#/, ''); })
      .filter(Boolean);

    var data = {
      title: title,
      due: form.querySelector('#task-due').value,
      notes: form.querySelector('#task-notes').value.trim(),
      itemId: form.querySelector('#task-item').value,
      priority: form.querySelector('#task-priority').value || 'normal',
      repeat: form.querySelector('#task-repeat').value || 'none',
      tags: tags
    };

    if (c.isNew) {
      S.state.tasks.unshift({
        id: c.id,
        title: data.title,
        due: data.due,
        notes: data.notes,
        itemId: data.itemId,
        done: false,
        priority: data.priority,
        tags: data.tags,
        repeat: data.repeat
      });
      U.toast('Task created');
    } else {
      var task = S.findTask(c.id);
      if (task) {
        task.title = data.title;
        task.due = data.due;
        task.notes = data.notes;
        task.itemId = data.itemId;
        task.priority = data.priority;
        task.tags = data.tags;
        task.repeat = data.repeat;
      }
      U.toast('Task saved');
    }

    S.persist();
    U.closeModal();
    App.render();
  }

  App.modals = {
    reset: reset,
    ctx: ctx,
    openItem: openItem,
    openTask: openTask,
    addLog: addLog,
    addFieldRow: addFieldRow,
    saveItem: saveItem,
    saveTask: saveTask,
    fieldRowHTML: fieldRowHTML,
    valueWidgetHTML: valueWidgetHTML,
    selectOptionsHTML: selectOptionsHTML
  };
})(window.App);
