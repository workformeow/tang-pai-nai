import { inject } from '@angular/core'
import { Router } from '@angular/router'
import type { Routes } from '@angular/router'
import { AuthStore, PHONE_FEATURE } from '@/core/auth'

/** Demo rule 9: pages a demo can't use; an old link or a typed address lands on the Account tab. */
const notInDemo = () =>
  inject(AuthStore).user()?.isDemo !== true || inject(Router).createUrlTree(['/account'])

export default [
  {
    path: '',
    title: 'title.account',
    loadComponent: async () =>
      import('./pages/account-page/account-page').then((m) => m.AccountPage),
  },
  {
    path: 'security',
    title: 'title.security',
    loadComponent: async () =>
      import('./pages/security-page/security-page').then((m) => m.SecurityPage),
  },
  {
    path: 'phone',
    title: 'title.phone',
    // Held back with the rest of phone (`PHONE_FEATURE`): an old link lands on Security.
    canActivate: [
      () => inject(PHONE_FEATURE) || inject(Router).createUrlTree(['/account/security']),
      notInDemo,
    ],
    loadComponent: async () => import('./pages/phone-page/phone-page').then((m) => m.PhonePage),
  },
  {
    path: 'password',
    canActivate: [notInDemo],
    title: 'title.password',
    loadComponent: async () =>
      import('./pages/password-page/password-page').then((m) => m.PasswordPage),
  },
  {
    path: 'books',
    title: 'title.books',
    loadComponent: async () => import('./pages/books-page/books-page').then((m) => m.BooksPage),
  },
  {
    path: 'wallets',
    title: 'title.walletsManage',
    loadComponent: async () =>
      import('./pages/wallets-manage-page/wallets-manage-page').then((m) => m.WalletsManagePage),
  },
  {
    path: 'categories',
    title: 'title.categories',
    loadComponent: async () =>
      import('./pages/categories-page/categories-page').then((m) => m.CategoriesPage),
  },
  {
    path: 'tags',
    title: 'title.tags',
    loadComponent: async () => import('./pages/tags-page/tags-page').then((m) => m.TagsPage),
  },
  {
    path: 'sharing',
    canActivate: [notInDemo],
    title: 'title.sharing',
    loadComponent: async () =>
      import('./pages/sharing-page/sharing-page').then((m) => m.SharingPage),
  },
  {
    path: 'links',
    canActivate: [notInDemo],
    title: 'title.reportLinks',
    loadComponent: async () => import('./pages/links-page/links-page').then((m) => m.LinksPage),
  },
  {
    path: 'export',
    title: 'title.export',
    loadComponent: async () => import('./pages/export-page/export-page').then((m) => m.ExportPage),
  },
  {
    path: 'appearance',
    title: 'title.appearance',
    loadComponent: async () =>
      import('./pages/appearance-page/appearance-page').then((m) => m.AppearancePage),
  },
  {
    path: 'install',
    title: 'title.install',
    loadComponent: async () =>
      import('./pages/install-page/install-page').then((m) => m.InstallPage),
  },
  {
    // Privacy rule 1; also open before sign-in at /auth/privacy.
    path: 'privacy',
    title: 'title.privacy',
    loadComponent: async () =>
      import('./pages/privacy-page/privacy-page').then((m) => m.PrivacyPage),
  },
  {
    // Privacy rules 4–11, from Account › Security.
    path: 'delete',
    canActivate: [notInDemo],
    title: 'title.deleteAccount',
    loadComponent: async () => import('./pages/delete-page/delete-page').then((m) => m.DeletePage),
  },
  {
    path: 'device',
    title: 'title.device',
    loadComponent: async () => import('./pages/device-page/device-page').then((m) => m.DevicePage),
  },
  {
    // Turn the PIN on, change it, or (`?off=1`) turn it off (offline-sync rules 2 and 4).
    path: 'pin',
    title: 'title.pin',
    loadComponent: async () => import('./pages/pin-page/pin-page').then((m) => m.PinPage),
  },
] satisfies Routes
