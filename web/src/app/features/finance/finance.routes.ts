import type { Routes } from '@angular/router'

export default [
  {
    path: '',
    title: 'title.finance',
    loadComponent: async () =>
      import('./pages/finance-page/finance-page').then((m) => m.FinancePage),
  },
] satisfies Routes
