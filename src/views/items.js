/* Items page (also serves /spaces/:name). */
(function (App) {
  'use strict';

  var C = App.core;
  var S = App.store;

  function html() {
    var space = App.viewState.space;
    var items = space === 'all'
      ? S.state.items
      : S.state.items.filter(function (i) { return i.space === space; });
    var heading = space === 'all' ? 'All items' : space;

    return (
      '<div class="page-head">' +
      '<div><h1>' + C.esc(heading) + '</h1><p class="muted">' + items.length + ' item' +
      (items.length === 1 ? '' : 's') + ' · every item keeps its own custom fields</p></div>' +
      '<button class="btn primary" data-action="new-item">+ New item</button>' +
      '</div>' +
      '<div class="search-row"><input id="item-search" class="input" placeholder="Search items, fields and details…" value="' +
      C.esc(App.viewState.query) + '" /></div>' +
      '<div id="item-list" class="item-grid">' + listHTML() + '</div>'
    );
  }

  function listHTML() {
    var space = App.viewState.space;
    var q = App.viewState.query.trim().toLowerCase();
    var items = S.state.items.filter(function (item) {
      if (space !== 'all' && item.space !== space) return false;
      if (!q) return true;
      var hay = [item.title, item.space]
        .concat((item.fields || []).map(function (f) { return f.name + ' ' + S.fieldValueText(f); }))
        .concat((item.log || []).map(function (l) { return l.text; }))
        .join(' ')
        .toLowerCase();
      return hay.indexOf(q) !== -1;
    });

    if (!items.length) {
      if (!S.state.items.length) {
        return (
          '<div class="empty-state"><strong>No items yet</strong>' +
          'Create an item for each person or call you are working on. Add a “Date &amp; time” field and it appears on the calendar.</div>'
        );
      }
      return '<div class="empty-state"><strong>' +
        (q ? 'Nothing matches “' + C.esc(App.viewState.query) + '”' : 'Nothing in this space yet') +
        '</strong>' + (q ? 'Try another word.' : 'Use “+ New item” to add one here.') + '</div>';
    }

    return items.map(cardHTML).join('');
  }

  function cardHTML(item) {
    var fields = (item.fields || []).filter(function (f) { return S.fieldValueText(f) !== ''; });
    var when = fields.filter(function (f) { return f.type === 'datetime'; })[0];
    var tasks = S.state.tasks.filter(function (t) { return t.itemId === item.id; });
    var open = tasks.filter(function (t) { return !t.done; }).length;
    var notes = (item.log || []).length;

    var details = fields
      .slice(0, 4)
      .map(function (f) {
        return '<div class="kv"><span class="kv-k">' + C.esc(f.name) + '</span><span class="kv-v">' +
          S.fieldValueHTML(f) + '</span></div>';
      })
      .join('');

    var archived = open ? open + ' open task' + (open === 1 ? '' : 's') : 'No open tasks';

    return (
      '<article class="card item-card" tabindex="0" data-action="open-item" data-id="' + C.esc(item.id) + '">' +
      '<div class="item-card-top"><h3>' + C.esc(item.title) + '</h3>' +
      '<span class="pill-stack">' +
      (App.viewState.space === 'all' ? '<span class="pill space">' + C.esc(item.space || '—') + '</span>' : '') +
      (when ? '<span class="pill date">' + C.esc(C.fmtDayShort(when.value)) + '</span>' : '') +
      '</span>' +
      '</div>' +
      '<div class="kv-list">' + (details || '<p class="empty-inline">No details yet.</p>') + '</div>' +
      '<div class="item-card-foot"><span>' + archived +
      (notes ? ' · ' + notes + ' note' + (notes === 1 ? '' : 's') : '') +
      '</span><span class="muted">Edit →</span></div>' +
      '</article>'
    );
  }

  App.views = App.views || {};
  App.views.items = { html: html, listHTML: listHTML };
})(window.App);
