/* Core helpers shared by every module: ids, escaping, dates and formatting. */
window.App = window.App || {};

(function (App) {
  'use strict';

  var MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  var WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var PRIORITIES = [['high', 'High'], ['normal', 'Normal'], ['low', 'Low']];
  var REPEATS = [['none', 'Does not repeat'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']];
  var FIELD_TYPES = [
    ['text', 'Text'],
    ['textarea', 'Long text'],
    ['number', 'Number'],
    ['phone', 'Phone'],
    ['email', 'Email'],
    ['datetime', 'Date & time'],
    ['select', 'Select from options'],
    ['checkbox', 'Checkbox']
  ];

  function settings() {
    var state = App.store && App.store.state;
    return (state && state.settings) || { clock24: false, weekStart: 0, defaultTaskTime: '09:00' };
  }

  function uid() {
    return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  }

  function esc(value) {
    return String(value === null || value === undefined ? '' : value).replace(
      /[&<>"']/g,
      function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      }
    );
  }

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function parseLocal(value) {
    if (!value) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(value);
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  }

  function isoLocal(date) {
    return (
      date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
      'T' + pad(date.getHours()) + ':' + pad(date.getMinutes())
    );
  }

  function dateKey(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function isSameDay(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  function addDays(date, n) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
  }

  function addMonths(date, n) {
    return new Date(date.getFullYear(), date.getMonth() + n, 1);
  }

  function firstOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  function weekStartsOn() {
    return settings().weekStart === 1 ? 1 : 0;
  }

  function startOfWeek(date) {
    var offset = (date.getDay() - weekStartsOn() + 7) % 7;
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() - offset);
  }

  function weekdayLabels() {
    var out = [];
    for (var i = 0; i < 7; i++) out.push(WEEKDAYS[(i + weekStartsOn()) % 7]);
    return out;
  }

  function clock24() {
    return !!settings().clock24;
  }

  function fmtTime(date) {
    var h = date.getHours();
    var m = date.getMinutes();
    if (clock24()) return pad(h) + ':' + pad(m);
    var ap = h < 12 ? 'AM' : 'PM';
    h = h % 12 || 12;
    return m ? h + ':' + pad(m) + ' ' + ap : h + ' ' + ap;
  }

  function fmtDateTime(value) {
    var d = parseLocal(value);
    if (!d) return '';
    return MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getDate() + ', ' + d.getFullYear() + ' · ' + fmtTime(d);
  }

  function fmtDayShort(value) {
    var d = parseLocal(value);
    if (!d) return '';
    return WEEKDAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getDate();
  }

  function dayTitle(key) {
    var d = parseLocal(key);
    if (!d) return '';
    return WEEKDAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
  }

  function keyLabel(key) {
    var d = parseLocal(key);
    if (!d) return key;
    return WEEKDAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getDate();
  }

  App.core = {
    MONTHS: MONTHS,
    WEEKDAYS: WEEKDAYS,
    PRIORITIES: PRIORITIES,
    REPEATS: REPEATS,
    FIELD_TYPES: FIELD_TYPES,
    settings: settings,
    uid: uid,
    esc: esc,
    pad: pad,
    parseLocal: parseLocal,
    isoLocal: isoLocal,
    dateKey: dateKey,
    isSameDay: isSameDay,
    addDays: addDays,
    addMonths: addMonths,
    firstOfMonth: firstOfMonth,
    weekStartsOn: weekStartsOn,
    startOfWeek: startOfWeek,
    weekdayLabels: weekdayLabels,
    clock24: clock24,
    fmtTime: fmtTime,
    fmtDateTime: fmtDateTime,
    fmtDayShort: fmtDayShort,
    dayTitle: dayTitle,
    keyLabel: keyLabel
  };
})(window.App);
