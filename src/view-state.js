/* UI state that is not part of the saved data: current filters, calendar cursor. */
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
    agendaDay: ''
  };
})(window.App);
