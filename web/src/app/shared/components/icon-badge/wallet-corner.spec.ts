import { Component, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { WalletCorner } from './wallet-corner'

@Component({
  imports: [WalletCorner],
  template: `<app-wallet-corner
    icon="lucideWallet"
    color="#2563eb"
    [creditCard]="card()"
    [cardLabel]="label()"
  />`,
})
class Host {
  card = signal(false)
  label = signal('')
}

describe('WalletCorner', () => {
  const render = (card: boolean, label = '') => {
    const fixture = TestBed.createComponent(Host)
    fixture.componentInstance.card.set(card)
    fixture.componentInstance.label.set(label)
    fixture.detectChanges()
    const element = fixture.nativeElement as HTMLElement
    const badge = element.querySelector<HTMLElement>('app-icon-badge > span')
    return { element, badge }
  }

  it('draws a 20px circle for a wallet', () => {
    const { element, badge } = render(false, 'บัตรเครดิต')
    expect(badge?.classList).toContain('rounded-full')
    expect(badge?.style.width).toBe('20px')
    expect(element.querySelector('.sr-only')).toBeNull()
  })

  it('draws a credit card as a rounded square of the same size, named for screen readers', () => {
    const { element, badge } = render(true, 'บัตรเครดิต')
    expect(badge?.classList).toContain('rounded-sm')
    expect(badge?.classList).not.toContain('rounded-full')
    expect(badge?.style.width).toBe('20px')
    expect(element.querySelector('.sr-only')?.textContent).toBe('บัตรเครดิต')
  })
})
