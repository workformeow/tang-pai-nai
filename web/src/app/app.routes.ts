import type { Routes } from '@angular/router'
import { shellGuard } from '@/core/offline'
import { AppShell } from '@/layout'

export const routes: Routes = [
  // Sign-in flow: full screen, outside the shell (no tab bar).
  {
    path: 'auth',
    loadChildren: async () => import('@/features/auth').then((m) => m.authRoutes),
  },
  // A report shared by link: for anyone, so outside the shell and its guard.
  {
    path: 's/:token',
    title: 'title.sharedReport',
    loadComponent: async () => import('@/features/reports').then((m) => m.SharedReportPage),
  },
  // A book shared by link, likewise.
  {
    path: 'b/:token',
    title: 'title.sharedBook',
    loadComponent: async () => import('@/features/book-link').then((m) => m.SharedBookPage),
  },
  {
    path: '',
    component: AppShell,
    canActivate: [shellGuard],
    canActivateChild: [shellGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'transactions' },
      // Addresses from before the Finance tab (2026-12); the rest of the path and its query stay.
      { path: 'wallets', redirectTo: 'finance' },
      { path: 'account/recurring', redirectTo: 'finance/recurring' },
      { path: 'transactions/events', redirectTo: 'finance/events' },
      { path: 'transactions/activity', redirectTo: 'finance/activity' },
      {
        path: 'transactions',
        loadChildren: async () =>
          import('@/features/transactions').then((m) => m.transactionsRoutes),
      },
      {
        path: 'finance/debts',
        loadChildren: async () => import('@/features/debts').then((m) => m.debtsRoutes),
      },
      {
        path: 'finance/recurring',
        loadChildren: async () => import('@/features/recurring').then((m) => m.recurringRoutes),
      },
      {
        path: 'finance/events',
        loadChildren: async () => import('@/features/events').then((m) => m.eventsRoutes),
      },
      {
        path: 'finance/activity',
        loadChildren: async () => import('@/features/activity').then((m) => m.activityRoutes),
      },
      {
        path: 'finance',
        loadChildren: async () => import('@/features/finance').then((m) => m.financeRoutes),
      },
      {
        path: 'reports',
        loadChildren: async () => import('@/features/reports').then((m) => m.reportsRoutes),
      },
      {
        path: 'account',
        loadChildren: async () => import('@/features/account').then((m) => m.accountRoutes),
      },
    ],
  },
  { path: '**', redirectTo: '' },
]
