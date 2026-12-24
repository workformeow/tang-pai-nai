import type { Routes } from '@angular/router'

export default [
  {
    path: '',
    title: 'title.activity',
    loadComponent: async () =>
      import('./pages/activity-page/activity-page').then((m) => m.ActivityPage),
  },
] satisfies Routes
