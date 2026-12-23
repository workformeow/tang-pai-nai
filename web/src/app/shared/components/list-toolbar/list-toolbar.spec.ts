import { Component, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import th from '@/core/i18n/th.json'
import { ListToolbar } from './list-toolbar'

@Component({
  imports: [ListToolbar],
  template: `<app-list-toolbar
    headingId="things"
    heading="สิ่งของ (3)"
    [addLabel]="addLabel()"
    [canOrder]="canOrder()"
    [(ordering)]="ordering"
    [disabled]="disabled()"
    (add)="added = added + 1"
  />`,
})
class Host {
  addLabel = signal<string | null>('เพิ่มสิ่งของ')
  canOrder = signal(true)
  ordering = signal(false)
  disabled = signal(false)
  added = 0
}

describe('ListToolbar', () => {
  const setup = () => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { th },
          translocoConfig: { availableLangs: ['th'], defaultLang: 'th' },
          preloadLangs: true,
        }),
      ],
    })
    const fixture = TestBed.createComponent(Host)
    fixture.detectChanges()
    const element = fixture.nativeElement as HTMLElement
    const host = element.querySelector('app-list-toolbar') as HTMLElement
    const button = (label: string) =>
      element.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
    const update = () => {
      fixture.detectChanges()
    }
    return { fixture, host, button, update }
  }

  it('heads the list with an h2 for its aria-labelledby, sticky under the header', () => {
    const { host } = setup()
    const heading = host.querySelector('h2')
    expect(heading?.id).toBe('things')
    expect(heading?.textContent.trim()).toBe('สิ่งของ (3)')
    expect(host.classList).toContain('sticky')
    expect(host.classList).toContain('tpn-list-toolbar')
  })

  it('adds with ＋, named by its label, and leaves ＋ out without one', () => {
    const { fixture, button, update } = setup()
    button('เพิ่มสิ่งของ')?.click()
    expect(fixture.componentInstance.added).toBe(1)
    fixture.componentInstance.addLabel.set(null)
    update()
    expect(button('เพิ่มสิ่งของ')).toBeNull()
  })

  it('turns order mode on with ⇅ and off with ✓, folding ＋ away meanwhile', () => {
    const { fixture, host, button, update } = setup()
    button(th.listToolbar.order)?.click()
    update()
    expect(fixture.componentInstance.ordering()).toBe(true)
    expect(button(th.listToolbar.order)).toBeNull()
    const slot = host.querySelector<HTMLElement>('.tpn-add-slot')
    expect(slot?.classList).toContain('tpn-add-gone')
    expect(slot?.hasAttribute('inert')).toBe(true)
    button(th.listToolbar.orderDone)?.click()
    update()
    expect(fixture.componentInstance.ordering()).toBe(false)
    expect(slot?.hasAttribute('inert')).toBe(false)
  })

  it('shows ⇅ only when the list can be ordered', () => {
    const { fixture, button, update } = setup()
    fixture.componentInstance.canOrder.set(false)
    update()
    expect(button(th.listToolbar.order)).toBeNull()
  })

  it('keeps both buttons, disabled, when writing is off', () => {
    const { fixture, button, update } = setup()
    fixture.componentInstance.disabled.set(true)
    update()
    expect(button(th.listToolbar.order)?.disabled).toBe(true)
    expect(button('เพิ่มสิ่งของ')?.disabled).toBe(true)
  })

  it('is stuck once the page has scrolled it up to its sticky top', () => {
    const { host, update } = setup()
    expect(host.classList).not.toContain('tpn-stuck')
    Object.defineProperty(window, 'scrollY', { value: 300, configurable: true })
    host.style.top = '56px'
    host.getBoundingClientRect = () => ({ top: 56 }) as DOMRect
    window.dispatchEvent(new Event('scroll'))
    update()
    expect(host.classList).toContain('tpn-stuck')
    expect(host.classList).toContain('border-border')
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
    window.dispatchEvent(new Event('scroll'))
    update()
    expect(host.classList).not.toContain('tpn-stuck')
  })
})
