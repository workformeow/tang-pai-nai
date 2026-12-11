import { Component, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { TabRow } from './tab-row'
import type { TabRowOption } from './tab-row'

@Component({
  imports: [TabRow],
  template: `<app-tab-row
    label="ประเภทหมวดหมู่"
    [tabs]="tabs()"
    [selected]="selected()"
    (choose)="chosen.push($event)"
  />`,
})
class Host {
  chosen: string[] = []
  selected = signal<'expense' | 'income'>('expense')
  tabs = signal<TabRowOption<'expense' | 'income'>[]>([
    { id: 'expense', label: 'รายจ่าย (12)' },
    { id: 'income', label: 'รายรับ (5)' },
  ])
}

describe('TabRow', () => {
  const setup = () => {
    const fixture = TestBed.createComponent(Host)
    fixture.detectChanges()
    const element = fixture.nativeElement as HTMLElement
    const tabs = () => [...element.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
    return { fixture, element, tabs }
  }

  it('is a named tablist marked for Liquid Glass, one tab per option with its label', () => {
    const { element, tabs } = setup()
    const list = element.querySelector('[role="tablist"]')
    expect(list?.getAttribute('aria-label')).toBe('ประเภทหมวดหมู่')
    expect(list?.classList).toContain('tpn-segmented')
    expect(tabs().map((tab) => tab.textContent.trim())).toEqual(['รายจ่าย (12)', 'รายรับ (5)'])
  })

  it('marks the selected tab and follows the parent', () => {
    const { fixture, tabs } = setup()
    expect(tabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false'])
    fixture.componentInstance.selected.set('income')
    fixture.detectChanges()
    expect(tabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual(['false', 'true'])
  })

  it("emits a tab's id when tapped and leaves the selection to the parent", () => {
    const { fixture, tabs } = setup()
    tabs()[1].click()
    fixture.detectChanges()
    expect(fixture.componentInstance.chosen).toEqual(['income'])
    expect(tabs()[1].getAttribute('aria-selected')).toBe('false')
  })
})
