import type { Routes } from '@angular/router'

export default [
  {
    path: '',
    title: 'title.recurring',
    loadComponent: async () =>
      import('./pages/recurring-page/recurring-page').then((m) => m.RecurringPage),
  },
] satisfies Routes
