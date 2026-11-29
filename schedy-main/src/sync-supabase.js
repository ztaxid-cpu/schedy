/* Workspace sync: one private JSON document per signed-in user (RLS secured).
   Also imports the pre-account localStorage copy into that user's workspace. */
(function (App) {
  'use strict';

  var LEGACY_KEY = 'podiolite.v1';
  var timer = null;
  var hooked = false;
  var userId = null;
  var saving = false;

  function keyFor(id) {
    return LEGACY_KEY + '.' + id;
  }

  function readLegacy() {
    try {
      return JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null');
    } catch (err) {
      return null;
    }
  }

  function hasContent(data) {
    if (!data) return false;
    var items = Array.isArray(data.items) ? data.items.length : 0;
    var tasks = Array.isArray(data.tasks) ? data.tasks.length : 0;
    return items > 0 || tasks > 0;
  }

  function hook() {
    if (hooked) return;
    hooked = true;
    App.store.subscribe(function () {
      if (!App.auth.signedIn()) return;
      clearTimeout(timer);
      timer = setTimeout(saveNow, 800);
    });
  }

  async function saveNow() {
    if (!App.auth.signedIn() || !userId || saving) return;
    saving = true;
    var result = await App.backend.client
      .from('workspaces')
      .update({ data: App.store.state })
      .eq('user_id', userId);
    saving = false;
    if (result.error) App.ui.toast('Could not save to the server — kept in this browser.');
  }

  async function load() {
    if (!App.backend.configured || !App.auth.session) return false;

    userId = App.auth.session.user.id;
    var legacy = readLegacy();
    var result = await App.backend.client.from('workspaces').select('data').eq('user_id', userId).maybeSingle();

    if (result.error) {
      App.ui.toast('Could not reach the server — using this browser’s copy.');
      App.store.setKey(keyFor(userId));
      return false;
    }

    var remote = result.data && result.data.data ? result.data.data : null;
    var importLegacy = !hasContent(remote) && hasContent(legacy);
    var source = importLegacy ? legacy : remote;
    var data = App.store.migrate(source) || App.store.empty();

    App.store.setKey(keyFor(userId));
    App.store.replace(data);
    hook();

    if (importLegacy) {
      await saveNow();
      try {
        localStorage.removeItem(LEGACY_KEY);
      } catch (err) {
        /* nothing else to do */
      }
      App.ui.toast('Imported the items and tasks saved in this browser');
    }

    return true;
  }

  /** Called after a successful sign-in or registration. */
  async function start() {
    var loaded = await load();
    App.render();
    return loaded;
  }

  App.sync = {
    load: load,
    start: start,
    saveNow: saveNow,
    keyFor: keyFor
  };
})(window.App);
