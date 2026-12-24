import { routes } from './app.routes'

describe('routes', () => {
  it('sends the addresses from before the Finance tab to where the pages are now', () => {
    const children = routes.flatMap((route) => route.children ?? [])
    const moved = children.filter((route) => route.path && route.redirectTo)
    expect(Object.fromEntries(moved.map((route) => [route.path, route.redirectTo]))).toEqual({
      wallets: 'finance',
      'account/recurring': 'finance/recurring',
      'transactions/events': 'finance/events',
      'transactions/activity': 'finance/activity',
    })
    // Each comes before the tab whose path it starts with, or that tab would take it.
    const paths = children.map((route) => route.path)
    expect(paths.indexOf('transactions/events')).toBeLessThan(paths.indexOf('transactions'))
    expect(paths.indexOf('account/recurring')).toBeLessThan(paths.indexOf('account'))
  })
})
