/* Backup and data transfer: JSON backup/restore and items CSV. */
(function (App) {
  'use strict';

  var C = App.core;
  var S = App.store;
  var U = App.ui;

  var pendingKind = '';

  function downloadFile(name, text, mime) {
    try {
      var blob = new Blob([text], { type: mime || 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(url);
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 1500);
    } catch (err) {
      U.toast('This browser blocked the download.');
    }
  }

  function exportJSON() {
    var payload = {
      app: 'Podio Lite',
      version: 2,
      exportedAt: new Date().toISOString(),
      spaces: S.state.spaces,
      items: S.state.items,
      tasks: S.state.tasks,
      settings: S.state.settings
    };
    downloadFile('podio-lite-' + C.dateKey(new Date()) + '.json', JSON.stringify(payload, null, 2));
    U.toast('Backup exported — keep it somewhere safe');
  }

  function mergeJSON(data) {
    (data.spaces || []).forEach(function (space) {
      if (!S.state.spaces.some(function (x) { return x.name === space.name; })) {
        S.state.spaces.push({ id: C.uid(), name: space.name });
      }
    });
    var names = S.state.spaces.map(function (s) { return s.name; });
    (data.items || []).forEach(function (item) {
      if (names.indexOf(item.space) === -1) item.space = names[0];
      item.id = item.id || C.uid();
      S.state.items.push(item);
    });
    (data.tasks || []).forEach(function (task) {
      task.id = task.id || C.uid();
      S.state.tasks.push(task);
    });
  }

  function importJSON(text) {
    var data;
    try {
      data = JSON.parse(text);
    } catch (err) {
      U.toast('That file is not valid JSON.');
      return;
    }
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.tasks)) {
      U.toast('That backup does not look like a Podio Lite file.');
      return;
    }

    var replace = confirm(
      'Replace everything with this backup?\n\nOK = replace · Cancel = merge into what is here'
    );
    var migrating = S.migrate(JSON.parse(JSON.stringify(data)));

    if (replace) {
      S.state.spaces = migrating.spaces;
      S.state.items = migrating.items;
      S.state.tasks = migrating.tasks;
      S.state.settings = migrating.settings;
      U.toast('Backup restored');
    } else {
      mergeJSON(migrating);
      U.toast('Backup merged');
    }

    S.persist();
    App.viewState.space = 'all';
    App.navigate('/');
  }

  function csvCell(value) {
    var s = value === null || value === undefined ? '' : String(value);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function exportItemsCSV() {
    var names = [];
    S.state.items.forEach(function (i) {
      (i.fields || []).forEach(function (f) {
        if (names.indexOf(f.name) === -1) names.push(f.name);
      });
    });

    var lines = [['Title', 'Space'].concat(names).map(csvCell).join(',')];
    S.state.items.forEach(function (item) {
      var row = [item.title, item.space || ''];
      names.forEach(function (name) {
        var field = (item.fields || []).filter(function (f) { return f.name === name; })[0];
        if (!field) row.push('');
        else if (field.type === 'checkbox') row.push(field.value ? 'Yes' : 'No');
        else row.push(field.value);
      });
      lines.push(row.map(csvCell).join(','));
    });

    downloadFile('podio-items-' + C.dateKey(new Date()) + '.csv', lines.join('\r\n'), 'text/csv');
    U.toast('Items exported as CSV');
  }

  function parseCSV(text) {
    var rows = [];
    var row = [];
    var field = '';
    var quoted = false;

    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            quoted = false;
          }
        } else {
          field += c;
        }
      } else if (c === '"') {
        quoted = true;
      } else if (c === ',') {
        row.push(field);
        field = '';
      } else if (c === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else if (c !== '\r') {
        field += c;
      }
    }

    if (field !== '' || row.length) {
      row.push(field);
      rows.push(row);
    }

    return rows.filter(function (r) {
      return r.some(function (v) { return String(v).trim() !== ''; });
    });
  }

  function detectType(raw) {
    var s = String(raw).trim();
    if (/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2})?$/.test(s)) return 'datetime';
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) return 'email';
    if (/^[+\d][\d\s\-()]{6,}$/.test(s)) return 'phone';
    if (s !== '' && !isNaN(Number(s))) return 'number';
    return 'text';
  }

  function importItemsCSV(text) {
    var rows = parseCSV(text);
    if (rows.length < 2) {
      U.toast('That CSV has no item rows.');
      return;
    }

    var header = rows[0].map(function (h) { return h.trim(); });
    var titleIndex = header.findIndex(function (h) { return /^title$/i.test(h); });
    if (titleIndex === -1) titleIndex = 0;
    var spaceIndex = header.findIndex(function (h) { return /^space$/i.test(h); });
    var fallbackSpace = App.defaultSpaceName();
    var added = 0;

    rows.slice(1).forEach(function (row) {
      var title = String(row[titleIndex] === undefined ? '' : row[titleIndex]).trim();
      if (!title) return;

      var space = spaceIndex !== -1 ? String(row[spaceIndex] || '').trim() : '';
      if (!space) space = fallbackSpace;
      if (!S.state.spaces.some(function (s) { return s.name === space; })) {
        S.state.spaces.push({ id: C.uid(), name: space });
      }

      var fields = [];
      header.forEach(function (name, index) {
        if (index === titleIndex || index === spaceIndex) return;
        var raw = row[index] === undefined ? '' : String(row[index]);
        if (raw.trim() === '') return;
        fields.push({ id: C.uid(), name: name, type: detectType(raw), value: raw });
      });

      S.state.items.unshift({
        id: C.uid(),
        title: title,
        space: space,
        fields: fields,
        log: [],
        createdAt: Date.now()
      });
      added++;
    });

    S.persist();
    App.render();
    U.toast(added + ' item' + (added === 1 ? '' : 's') + ' imported');
  }

  function askFor(kind) {
    pendingKind = kind;
    var input = document.getElementById('file-input');
    if (input) input.click();
  }

  function handleFile(file) {
    if (!file) return;
    var kind = pendingKind || (/\.csv$/i.test(file.name) ? 'csv' : 'json');
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result || '');
      if (kind === 'csv') importItemsCSV(text);
      else importJSON(text);
    };
    reader.onerror = function () {
      U.toast('Could not read that file.');
    };
    reader.readAsText(file);
  }

  App.backup = {
    exportJSON: exportJSON,
    importJSON: importJSON,
    exportItemsCSV: exportItemsCSV,
    importItemsCSV: importItemsCSV,
    askFor: askFor,
    handleFile: handleFile
  };
})(window.App);
