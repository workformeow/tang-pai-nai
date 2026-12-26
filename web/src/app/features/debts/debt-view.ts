import type { DebtItem } from '@/core/debt'
import type { Translate } from '@/core/recurring'
import { shortDate } from '@/core/recurring'
import type { Wallet, WalletService } from '@/core/wallet'
import type { HeroFact } from '@/shared/components/hero-card'
import { walletPickItem } from '@/shared/components/wallet-pick'
import type { WalletPickItem } from '@/shared/components/wallet-pick'
import { formatAmount, formatMoney, fromDay } from '@/shared/utils'

/** A debt as its list row says it (debt → Web screens, mock-up frames 2 and 10). */
export interface DebtRow {
  item: DebtItem
  /** The note (or how it was closed). */
  sub: string
  /** "คืนแล้ว 4,000.00 จาก 10,000.00" (no symbol, like the list's amounts). */
  progress: string
  left: string
  /** The bar's filled share, 0–100. */
  share: number
  /** "ครบ 31 ธ.ค." / "เลย 10 มิ.ย." / "คืนครบ" / "ยกหนี้". */
  when: string
}

/** The bar's filled share, 0–100. */
const paidShare = (item: DebtItem): number =>
  item.total > 0 ? Math.min(100, Math.round((100 * item.paid) / item.total)) : 0

export const debtRow = (item: DebtItem, t: Translate, locale: string): DebtRow => {
  const { debt } = item
  const money = (minor: number) => formatAmount(minor, item.minorUnit, locale)
  const progress =
    debt.countAs === 'repaid'
      ? t('debts.instalmentsPaid', { count: item.instalments, paid: money(item.paid) })
      : t(`debts.paidOf.${debt.direction}`, { paid: money(item.paid), total: money(item.total) })
  const closedOn = item.lastOn ? shortDate(item.lastOn, locale) : ''
  const sub = item.closed
    ? t(item.forgiven ? 'debts.closedForgiven' : 'debts.closedPaid', { date: closedOn })
    : debt.note
  let when = ''
  if (item.left < 0) {
    when = t('debts.overpaid')
  } else if (debt.dueOn) {
    when = t(item.overdue ? 'debts.overdueOn' : 'debts.dueShort', {
      date: shortDate(debt.dueOn, locale, false),
    })
  }
  return {
    item,
    sub,
    progress: item.closed ? '' : progress,
    left: formatMoney(
      item.closed ? item.total : Math.abs(item.left),
      debt.currencyCode,
      item.minorUnit,
      locale
    ),
    share: paidShare(item),
    when,
  }
}

/**
 * A debt page's hero card: whose and how much is left, the bar, then what is paid back beside when
 * it is due (or how it was closed); `interest` is the line under the card, if any.
 */
export const debtHero = (item: DebtItem, t: Translate, locale: string, today: string) => {
  const { debt, closed } = item
  const money = (minor: number) => formatMoney(minor, debt.currencyCode, item.minorUnit, locale)
  return {
    name: heroName(item, t),
    amount: money(closed ? item.total : Math.abs(item.left)),
    share: paidShare(item),
    facts: closed
      ? closedFacts(item, t, locale)
      : [paidFact(item, t, money), ...dueFacts(item, t, locale, today)],
    interest:
      item.interest > 0
        ? t(`debts.interestTotal.${debt.direction}`, { amount: money(item.interest) })
        : '',
  }
}

const heroName = ({ debt, closed, left }: DebtItem, t: Translate): string => {
  const name = { name: debt.person }
  if (closed) {
    return t(`debts.hero.closed.${debt.direction}`, name)
  }
  if (left < 0) {
    return t('debts.hero.overpaid', name)
  }
  return debt.countAs === 'repaid'
    ? t('debts.hero.leftRepaid', name)
    : t(`debts.hero.left.${debt.direction}`, name)
}

/** `debts.hero.<key>` with `count`, or its `<key>One` form for one. */
const countedHero = (t: Translate, key: string, count: number, more = {}): string =>
  t(`debts.hero.${key}${count === 1 ? 'One' : ''}`, { count, ...more })

const paidFact = (item: DebtItem, t: Translate, money: (minor: number) => string): HeroFact => {
  const total = { total: money(item.total) }
  return {
    text: money(item.paid),
    label:
      item.debt.countAs === 'repaid'
        ? countedHero(t, 'instalments', item.instalments, total)
        : t(`debts.hero.paidOf.${item.debt.direction}`, total),
  }
}

const dueFacts = (item: DebtItem, t: Translate, locale: string, today: string): HeroFact[] => {
  const { dueOn } = item.debt
  if (!dueOn) {
    return []
  }
  const days = Math.round((fromDay(dueOn).getTime() - fromDay(today).getTime()) / 86_400_000)
  let text = countedHero(t, item.overdue ? 'overdueBy' : 'dueIn', Math.abs(days))
  if (days === 0) {
    text = t('debts.hero.dueToday')
  }
  return [
    {
      text,
      label: t('debts.hero.dueOn', { date: shortDate(dueOn, locale) }),
      ...(item.overdue ? { tone: 'warn' as const } : {}),
    },
  ]
}

const closedFacts = (item: DebtItem, t: Translate, locale: string): HeroFact[] =>
  item.lastOn
    ? [
        {
          text: t(item.forgiven ? 'debts.hero.forgiven' : 'debts.hero.paidBack'),
          label: t('debts.hero.closedOn', { date: shortDate(item.lastOn, locale) }),
        },
      ]
    : []

/** The debt sheets' wallet picker rows: balance, and the note of a wallet left out. */
export const walletPickItems = (
  wallets: readonly Wallet[],
  walletService: WalletService,
  locale: string,
  t: Translate
): WalletPickItem[] =>
  wallets.map((wallet) =>
    walletPickItem(wallet, {
      balance: walletService.balance(wallet),
      minorUnit: walletService.minorUnit(wallet.currencyCode),
      locale,
      excluded: t('wallets.excluded'),
    })
  )
