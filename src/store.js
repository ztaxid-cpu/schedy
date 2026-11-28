/* Data layer: state, persistence, migration, sample data and lookups. */
(function (App) {
  'use strict';

  var C = App.core;
  var STORE_KEY = 'podiolite.v1';
  var activeKey = STORE_KEY;
  var listeners = [];

  function defaultSettings() {
    return { clock24: false, weekStart: 0, defaultTaskTime: '09:00' };
  }

  function seedData() {
    var now = new Date();
    function at(dayOffset, hour, minute) {
      return C.isoLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, hour, minute || 0));
    }

    var clients = 'Clients';
    var leads = 'Leads';

    var maria = {
      id: C.uid(),
      title: 'Call Maria Santos',
      space: clients,
      createdAt: Date.now(),
      log: [{ id: C.uid(), at: Date.now() - 86400000, text: 'Left a voicemail about the renewal quote.' }],
      fields: [
        { id: C.uid(), name: 'Phone', type: 'phone', value: '+1 (555) 013-4400' },
        { id: C.uid(), name: 'Email', type: 'email', value: 'maria@example.com' },
        { id: C.uid(), name: 'Call time', type: 'datetime', value: at(0, 15, 30) },
        {
          id: C.uid(),
          name: 'Details',
          type: 'textarea',
          value: 'Follow up on the renewal quote she asked about last week.'
        },
        { id: C.uid(), name: 'Status', type: 'select', value: 'Contacted', options: ['New', 'Contacted', 'Won', 'Lost'] }
      ]
    };

    var james = {
      id: C.uid(),
      title: 'Call James Lee',
      space: leads,
      createdAt: Date.now(),
      log: [],
      fields: [
        { id: C.uid(), name: 'Phone', type: 'phone', value: '+1 (555) 019-9000' },
        { id: C.uid(), name: 'Call time', type: 'datetime', value: at(2, 10, 0) },
        { id: C.uid(), name: 'Where from', type: 'select', value: 'Referral', options: ['Website', 'Referral', 'Event'] }
      ]
    };

    return {
      spaces: [
        { id: C.uid(), name: clients },
        { id: C.uid(), name: leads }
      ],
      items: [maria, james],
      tasks: [
        {
          id: C.uid(),
          title: 'Send proposal to Maria',
          due: at(0, 17, 0),
          done: false,
          itemId: maria.id,
          notes: 'Attach the updated pricing sheet.',
          priority: 'high',
          tags: ['proposal'],
          repeat: 'none'
        },
        {
          id: C.uid(),
          title: 'Prepare call script for James',
          due: at(2, 9, 30),
          done: false,
          itemId: james.id,
          notes: '',
          priority: 'normal',
          tags: ['prep'],
          repeat: 'none'
        },
        {
          id: C.uid(),
          title: 'Review notes from Monday calls',
          due: at(-2, 11, 0),
          done: true,
          itemId: '',
          notes: '',
          priority: 'low',
          tags: [],
          repeat: 'none'
        }
      ],
      settings: defaultSettings()
    };
  }

  function migrate(data) {
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.tasks)) return null;

    if (!Array.isArray(data.spaces) || !data.spaces.length) {
      data.spaces = [{ id: C.uid(), name: 'General' }];
    }
    data.spaces.forEach(function (s) {
      if (!s.id) s.id = C.uid();
      if (!s.name) s.name = 'General';
    });

    var names = data.spaces.map(function (s) { return s.name; });
    data.items.forEach(function (item) {
      if (!item.space || names.indexOf(item.space) === -1) item.space = names[0];
      if (!Array.isArray(item.log)) item.log = [];
      if (!Array.isArray(item.fields)) item.fields = [];
      item.fields.forEach(function (f) { if (!f.id) f.id = C.uid(); });
    });

    data.tasks.forEach(function (t) {
      if (!t.priority) t.priority = 'normal';
      if (!Array.isArray(t.tags)) t.tags = [];
      if (!t.repeat) t.repeat = 'none';
    });

    var base = defaultSettings();
    var given = data.settings || {};
    data.settings = {
      clock24: !!given.clock24,
      weekStart: given.weekStart === 1 ? 1 : 0,
      defaultTaskTime: given.defaultTaskTime || base.defaultTaskTime
    };

    return data;
  }

  var state;
  try {
    state = migrate(JSON.parse(localStorage.getItem(activeKey) || 'null'));
  } catch (err) {
    state = null;
  }
  if (!state) state = seedData();

  function notify() {
    listeners.forEach(function (fn) {
      try {
        fn(state);
      } catch (err) {
        /* a listener must never break saving */
      }
    });
  }

  function persist() {
    try {
      localStorage.setItem(activeKey, JSON.stringify(state));
    } catch (err) {
      if (App.ui) App.ui.toast('Could not save — browser storage is full or blocked.');
    }
    notify();
  }

  /** Replace the whole state (server load) without telling save listeners. */
  function replace(next) {
    if (!next) return;
    state = next;
    try {
      localStorage.setItem(activeKey, JSON.stringify(state));
    } catch (err) {
      /* the server copy is authoritative */
    }
  }

  function subscribe(fn) {
    listeners.push(fn);
  }

  /** A fresh, empty workspace (one space, no records). */
  function empty() {
    return {
      spaces: [{ id: C.uid(), name: 'General' }],
      items: [],
      tasks: [],
      settings: defaultSettings()
    };
  }

  /** Accounts keep their own browser copy, keyed by user id. */
  function setKey(key) {
    activeKey = key || STORE_KEY;
  }

  /** Forget the in-memory workspace (used when signing out). */
  function reset() {
    state = empty();
    notify();
  }

  function findItem(id) {
    for (var i = 0; i < state.items.length; i++) if (state.items[i].id === id) return state.items[i];
    return null;
  }

  function findTask(id) {
    for (var i = 0; i < state.tasks.length; i++) if (state.tasks[i].id === id) return state.tasks[i];
    return null;
  }

  function findSpace(id) {
    for (var i = 0; i < state.spaces.length; i++) if (state.spaces[i].id === id) return state.spaces[i];
    return null;
  }

  function spaceByName(name) {
    for (var i = 0; i < state.spaces.length; i++) if (state.spaces[i].name === name) return state.spaces[i];
    return null;
  }

  function settings() {
    return state.settings || defaultSettings();
  }

  function defaultSpaceName() {
    return state.spaces[0] ? state.spaces[0].name : 'General';
  }

  function fieldValueText(field) {
    if (field.value === '' || field.value === null || field.value === undefined) return '';
    if (field.type === 'datetime') return C.fmtDateTime(field.value);
    if (field.type === 'checkbox') return field.value ? 'Yes' : 'No';
    return String(field.value);
  }

  function fieldValueHTML(field) {
    var text = fieldValueText(field);
    if (field.type === 'phone') {
      var tel = String(field.value).replace(/[^\d+]/g, '');
      return '<a class="link" href="tel:' + C.esc(tel) + '">' + C.esc(text) + '</a>';
    }
    if (field.type === 'email') {
      return '<a class="link" href="mailto:' + C.esc(field.value) + '">' + C.esc(text) + '</a>';
    }
    return C.esc(text);
  }

  function openTaskCount() {
    return state.tasks.filter(function (t) { return !t.done; }).length;
  }

  function allTags() {
    var seen = {};
    var out = [];
    state.tasks.forEach(function (t) {
      (t.tags || []).forEach(function (tag) {
        var key = tag.toLowerCase();
        if (seen[key]) return;
        seen[key] = true;
        out.push(tag);
      });
    });
    return out.sort();
  }

  /** Calendar events: item date fields plus open tasks only. */
  function calendarEvents() {
    var out = [];

    state.items.forEach(function (item) {
      (item.fields || []).forEach(function (field) {
        if (field.type !== 'datetime' || !field.value) return;
        var d = C.parseLocal(field.value);
        if (!d) return;
        out.push({ kind: 'item', id: item.id, date: d, title: item.title, meta: field.name || 'Date & time' });
      });
    });

    state.tasks.forEach(function (task) {
      if (task.done || !task.due) return;
      var d = C.parseLocal(task.due);
      if (!d) return;
      var item = task.itemId ? findItem(task.itemId) : null;
      out.push({
        kind: 'task',
        id: task.id,
        date: d,
        title: task.title,
        meta: item ? item.title : 'Task',
        itemId: task.itemId || '',
        priority: task.priority || 'normal'
      });
    });

    return out;
  }

  function eventsByDay() {
    var byDay = {};
    calendarEvents().forEach(function (ev) {
      var k = C.dateKey(ev.date);
      if (!byDay[k]) byDay[k] = [];
      byDay[k].push(ev);
    });
    Object.keys(byDay).forEach(function (k) {
      byDay[k].sort(function (a, b) { return a.date - b.date; });
    });
    return byDay;
  }

  App.store = {
    STORE_KEY: STORE_KEY,
    defaultSettings: defaultSettings,
    seedData: seedData,
    migrate: migrate,
    empty: empty,
    setKey: setKey,
    reset: reset,
    persist: persist,
    replace: replace,
    subscribe: subscribe,
    findItem: findItem,
    findTask: findTask,
    findSpace: findSpace,
    spaceByName: spaceByName,
    settings: settings,
    defaultSpaceName: defaultSpaceName,
    fieldValueText: fieldValueText,
    fieldValueHTML: fieldValueHTML,
    openTaskCount: openTaskCount,
    allTags: allTags,
    calendarEvents: calendarEvents,
    eventsByDay: eventsByDay
  };

  Object.defineProperty(App.store, 'state', {
    get: function () { return state; },
    set: function (next) { state = next; }
  });
})(window.App);
