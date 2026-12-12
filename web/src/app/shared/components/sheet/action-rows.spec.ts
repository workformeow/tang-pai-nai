import { Component, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideIcons } from '@ng-icons/core'
import { lucideArchive, lucideTrash2 } from '@ng-icons/lucide'
import { ActionRows } from './action-rows'
import type { ActionRow } from './action-rows'

@Component({
  imports: [ActionRows],
  providers: [provideIcons({ lucideArchive, lucideTrash2 })],
  template: `<app-action-rows
    heading="จัดการ"
    headingId="test-actions"
    [actions]="actions()"
    (run)="ran.push($event)"
  />`,
})
class Host {
  ran: string[] = []
  actions = signal<ActionRow<'archive' | 'delete'>[]>([
    {
      id: 'archive',
      icon: 'lucideArchive',
      label: 'เก็บถาวร',
      note: 'ซ่อนจากรายการ',
      disabled: false,
      destructive: false,
    },
    {
      id: 'delete',
      icon: 'lucideTrash2',
      label: 'ลบ',
      note: null,
      disabled: false,
      destructive: true,
    },
  ])
}

describe('ActionRows', () => {
  const setup = () => {
    const fixture = TestBed.createComponent(Host)
    fixture.detectChanges()
    const element = fixture.nativeElement as HTMLElement
    const buttons = () => [...element.querySelectorAll('button')]
    return { fixture, element, buttons }
  }

  it('lists the rows under a heading that labels the section', () => {
    const { element, buttons } = setup()
    const section = element.querySelector('section')
    expect(section?.getAttribute('aria-labelledby')).toBe('test-actions')
    expect(element.querySelector('#test-actions')?.textContent.trim()).toBe('จัดการ')
    const lines = (b: HTMLButtonElement) =>
      [...b.querySelectorAll('.font-medium, .text-xs')].map((s) => s.textContent.trim()).join(' ')
    expect(buttons().map(lines)).toEqual(['เก็บถาวร ซ่อนจากรายการ', 'ลบ'])
    expect(buttons()[1].classList).toContain('text-destructive')
  })

  it("emits a row's id when tapped", () => {
    const { fixture, buttons } = setup()
    buttons()[1].click()
    expect(fixture.componentInstance.ran).toEqual(['delete'])
  })

  it('fades a disabled row without its chevron or red, its line saying why', () => {
    const { fixture, element, buttons } = setup()
    fixture.componentInstance.actions.update(([archive, remove]) => [
      archive,
      { ...remove, note: 'ลบไม่ได้', disabled: true },
    ])
    fixture.detectChanges()
    expect(buttons()[1].disabled).toBe(true)
    expect(buttons()[1].classList).not.toContain('text-destructive')
    expect(buttons()[1].querySelectorAll('ng-icon')).toHaveLength(1)
    expect(buttons()[0].querySelectorAll('ng-icon')).toHaveLength(2)
    expect(element.textContent).toContain('ลบไม่ได้')
  })
})
