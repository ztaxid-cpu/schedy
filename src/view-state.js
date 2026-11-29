/* UI state that is not saved: filters, calendar cursor, chat, theme. */
(function (App) {
  'use strict';

  App.viewState = {
    space: 'all',
    query: '',
    taskFilter: 'open',
    taskQuery: '',
    taskPriority: 'all',
    taskTag: 'all',
    taskQuick: 'all',
    cursor: new Date(),
    calMode: 'month',
    calDay: '',
    agendaDay: '',

    // chat
    chatRoom: 'general',
    chatDraft: '',
    chatReplyTo: null,
    chatBg: 'aurora',

    // account screens
    returnTo: '',
    loginUsername: '',
    registerValues: null,
    newRecovery: null,
    recover: null
  };
})(window.App);
