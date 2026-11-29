/* Chat tab: message list, reactions, polls, quotes, background chooser. */
(function (App) {
  'use strict';

  var C = App.core;
  var EMOJI = ['👍', '🔥', '❤️', '😄', '🎉'];

  function timeLabel(iso) {
    var d = new Date(iso);
    return C.fmtTime(d);
  }

  function pollHTML(m) {
    if (!m.poll) return '';
    var me = App.auth.session && App.auth.session.user.id;
    var total = 0;
    m.poll.options.forEach(function (o) { total += (o.votes || []).length; });
    return m.poll.options.map(function (o) {
      var votes = (o.votes || []).length;
      var pct = total ? Math.round((votes / total) * 100) : 0;
      var on = me && (o.votes || []).indexOf(me) !== -1;
      return '<button class="pollo' + (on ? ' on' : '') + '" data-action="chat-vote" data-id="' + C.esc(m.id) + '" data-option="' + C.esc(o.id) + '">' +
        '<i style="width:' + pct + '%"></i><span>' + C.esc(o.text) + '</span><b>' + pct + '%</b></button>';
    }).join('');
  }

  function msgHTML(m) {
    var me = App.auth.session && App.auth.session.user.id;
    var mine = me && m.author_id === me;
    var quoted = m.reply_to ? (App.chat.messages.filter(function (x) { return x.id === m.reply_to; })[0]) : null;
    var reactions = m.reactions || {};
    var keys = Object.keys(reactions);

    return '<div class="msg' + (mine ? ' me' : '') + '" id="m-' + C.esc(m.id) + '">' +
      '<small>' + C.esc(m.author_name || 'Someone') + ' · ' + C.esc(timeLabel(m.created_at)) + '</small>' +
      (quoted ? '<div class="quote">' + C.esc((quoted.body || '').slice(0, 80)) + '</div>' : '') +
      '<div class="mb">' + C.esc(m.body) + '</div>' +
      pollHTML(m) +
      '<div class="mact">' +
      EMOJI.map(function (e) {
        var on = me && (reactions[e] || []).indexOf(me) !== -1;
        var n = (reactions[e] || []).length;
        return '<button class="rx' + (on ? ' on' : '') + '" data-action="chat-react" data-id="' + C.esc(m.id) + '" data-emoji="' + e + '">' +
          e + (n ? ' ' + n : '') + '</button>';
      }).join('') +
      '<button class="rx" data-action="chat-reply" data-id="' + C.esc(m.id) + '" title="Quote">↩</button>' +
      '</div></div>';
  }

  function html() {
    var bg = App.viewState.chatBg || 'aurora';
    var replyTo = App.viewState.chatReplyTo;
    var quoted = replyTo ? App.chat.messages.filter(function (m) { return m.id === replyTo; })[0] : null;

    return '<div class="page-head"><div><h1>Chat</h1>' +
      '<p class="muted">Realtime — everyone signed in sees new messages immediately.</p></div>' +
      '<div class="sw">' +
      ['aurora', 'spotlight', 'glass', 'brutal', 'doodles', 'dots', 'grain'].map(function (b) {
        return '<button data-action="chat-bg" data-bg="' + b + '" class="' + (bg === b ? 'sel' : '') + '" title="' + b + '"></button>';
      }).join('') +
      '</div></div>' +
      '<div class="cwrap ' + (bg === 'brutal' || bg === 'doodles' || bg === 'dots' || bg === 'grain' ? '' : 'dk') + '" data-bg="' + bg + '">' +
      '<div class="cbg"><i></i><i></i><i></i></div>' +
      '<div id="cmsgs">' +
      (App.chat.messages.length ? App.chat.messages.map(msgHTML).join('') : '<p class="mute">No messages yet — say hello.</p>') +
      '</div></div>' +
      (quoted ? '<div class="quote">Replying to: ' + C.esc((quoted.body || '').slice(0, 90)) +
        ' <button class="x" data-action="chat-cancel-reply">cancel</button></div>' : '') +
      '<div class="tb">' +
      '<input id="chat-input" class="input" placeholder="Write a message…" style="flex:1" value="' + C.esc(App.viewState.chatDraft || '') + '" />' +
      '<button class="pill on" data-action="chat-send">Send</button>' +
      '<button class="pill" data-action="chat-poll">Poll</button>' +
      '</div>';
  }

  function render() {
    var host = document.getElementById('view');
    if (host && App.router.currentPath() === '/chat') host.innerHTML = html();
  }

  function openPoll() {
    var q = prompt('Poll question?');
    if (!q) return;
    var raw = prompt('Options (comma separated):');
    if (!raw) return;
    var opts = raw.split(',').map(function (s) { return s.trim(); }).filter(Boolean).map(function (text) {
      return { id: C.uid(), text: text, votes: [] };
    });
    App.chat.send(q + ' — vote below', { poll: { question: q, options: opts } });
  }

  App.views = App.views || {};
  App.views.chat = { html: html, render: render, openPoll: openPoll };
})(window.App);
