/* Realtime chat on public.chat_messages. One shared room by default. */
(function (App) {
  'use strict';

  var C = App.core, B = App.backend;
  var channel = null;
  var messages = [];
  var ready = false;
  var listeners = [];

  function emit() {
    listeners.forEach(function (fn) { try { fn(messages); } catch (e) {} });
  }

  function subscribe(fn) { listeners.push(fn); }

  function withAuthor(sql) { return sql; }

  async function load(room) {
    if (!B.configured || !App.auth.signedIn()) return [];
    var r = await B.client.from('chat_messages')
      .select('id, room, author_id, author_name, body, reply_to, poll, reactions, created_at')
      .eq('room', room || 'general')
      .order('created_at', { ascending: true })
      .limit(300);
    messages = r.error ? [] : (r.data || []);
    ready = true;
    emit();
    return messages;
  }

  function connect(room) {
    if (!B.configured || !App.auth.signedIn()) return;
    if (channel) B.client.removeChannel(channel);
    var name = room || 'general';
    channel = B.client.channel('chat:' + name)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'chat_messages', filter: 'room=eq.' + name },
        function (payload) {
          if (payload.eventType === 'INSERT') {
            if (!messages.some(function (m) { return m.id === payload.new.id; })) messages.push(payload.new);
          } else if (payload.eventType === 'UPDATE') {
            messages = messages.map(function (m) { return m.id === payload.new.id ? payload.new : m; });
          } else if (payload.eventType === 'DELETE') {
            messages = messages.filter(function (m) { return m.id !== payload.old.id; });
          }
          emit();
        })
      .subscribe();
  }

  async function send(body, opts) {
    opts = opts || {};
    var profile = App.auth.profile || {};
    var row = {
      room: opts.room || App.viewState.chatRoom || 'general',
      author_id: (App.auth.session && App.auth.session.user.id) || null,
      author_name: App.auth.displayName() || profile.username || 'Someone',
      body: String(body || '').slice(0, 4000),
      reply_to: opts.replyTo || null,
      poll: opts.poll || null
    };
    if (!row.body.trim()) return null;
    var r = await B.client.from('chat_messages').insert(row).select().single();
    if (r.error) { App.ui.toast(r.error.message || 'Could not send.'); return null; }
    return r.data;
  }

  async function react(id, emoji) {
    var me = App.auth.session && App.auth.session.user.id;
    if (!me) return;
    var found = messages.filter(function (m) { return m.id === id; })[0];
    if (!found) return;
    var reactions = Object.assign({}, found.reactions || {});
    var list = (reactions[emoji] || []).slice();
    var i = list.indexOf(me);
    if (i === -1) list.push(me); else list.splice(i, 1);
    if (list.length) reactions[emoji] = list; else delete reactions[emoji];
    var r = await B.client.from('chat_messages').update({ reactions: reactions }).eq('id', id);
    if (r.error) App.ui.toast('Could not react.');
  }

  async function vote(id, optionId) {
    var me = App.auth.session && App.auth.session.user.id;
    if (!me) return;
    var found = messages.filter(function (m) { return m.id === id; })[0];
    if (!found || !found.poll) return;
    var poll = JSON.parse(JSON.stringify(found.poll));
    poll.options.forEach(function (o) {
      o.votes = (o.votes || []).filter(function (v) { return v !== me; });
      if (o.id === optionId) o.votes.push(me);
    });
    var r = await B.client.from('chat_messages').update({ poll: poll }).eq('id', id);
    if (r.error) App.ui.toast('Could not vote.');
  }

  async function boot() {
    if (!B.configured || !App.auth.signedIn()) return;
    await load(App.viewState.chatRoom);
    connect(App.viewState.chatRoom);
  }

  App.chat = {
    boot: boot, load: load, connect: connect, send: send, react: react, vote: vote,
    subscribe: subscribe,
    get messages() { return messages; },
    get ready() { return ready; }
  };
})(window.App);
