import { Component, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { SheetSwitch } from './sheet-switch'

@Component({
  imports: [SheetSwitch],
  template: `<app-sheet-switch
    label="แชร์เป็น"
    [options]="options"
    [selected]="selected()"
    [slideFrom]="slideFrom()"
    (choose)="chosen.push($event)"
  />`,
})
class Host {
  options = [
    { id: 'image' as const, label: 'รูป' },
    { id: 'link' as const, label: 'ลิงก์' },
  ]
  selected = signal<'image' | 'link'>('image')
  slideFrom = signal<'image' | 'link' | null>(null)
  chosen: string[] = []
}

describe('SheetSwitch', () => {
  const setup = () => {
    const fixture = TestBed.createComponent(Host)
    const element = fixture.nativeElement as HTMLElement
    const tabs = () => [...element.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
    const place = () =>
      element.querySelector<HTMLElement>('app-switch-thumb')?.style.getPropertyValue('--place')
    return { fixture, element, tabs, place }
  }

  it('is a named tablist whose thumb follows the parent', () => {
    const { fixture, element, tabs, place } = setup()
    fixture.detectChanges()
    expect(element.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe('แชร์เป็น')
    expect(tabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false'])
    expect(place()).toBe('0')
    fixture.componentInstance.selected.set('link')
    fixture.detectChanges()
    expect(tabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual(['false', 'true'])
    expect(place()).toBe('1')
  })

  it('tells the parent of the other side only', () => {
    const { fixture, tabs } = setup()
    fixture.detectChanges()
    tabs()[0].click()
    expect(fixture.componentInstance.chosen).toEqual([])
    tabs()[1].click()
    expect(fixture.componentInstance.chosen).toEqual(['link'])
  })

  it('ends on the chosen side when it starts from another switch’s', async () => {
    const { fixture, tabs, place } = setup()
    fixture.componentInstance.selected.set('link')
    fixture.componentInstance.slideFrom.set('image')
    fixture.detectChanges()
    // Right for a screen reader from the start; only the thumb is on its way.
    expect(tabs()[1].getAttribute('aria-selected')).toBe('true')
    await fixture.whenStable()
    fixture.detectChanges()
    expect(place()).toBe('1')
  })
})
