import { Component, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import th from '@/core/i18n/th.json'
import { TAG_NONE } from '@/core/transaction'
import type { TagOption } from '@/core/transaction'
import { TagFilter } from './tag-filter'

const OPTIONS: TagOption[] = [
  { id: 'work', name: 'งาน', color: '#2563eb' },
  { id: 'claim', name: 'เบิกได้', color: '#16a34a' },
  { id: 'trip', name: 'ทริป', color: '#db2777' },
]

@Component({
  imports: [TagFilter],
  template: `<app-report-tag-filter
    [options]="options"
    [active]="active()"
    (chosen)="chosen.set($event)"
  />`,
})
class Host {
  options = OPTIONS
  active = signal<readonly string[]>([])
  chosen = signal<readonly string[] | null>(null)
}

describe('TagFilter (tag rule 9: several tags, a count on the chip)', () => {
  const render = (active: readonly string[] = []) => {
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
    fixture.componentInstance.active.set(active)
    fixture.detectChanges()
    const filter = fixture.debugElement.children[0].componentInstance as TagFilter
    return { fixture, filter, element: fixture.nativeElement as HTMLElement }
  }

  it('says "ทุกแท็ก", the one tag, or how many', () => {
    expect(render().element.textContent).toContain(th.tags.filterAll)
    TestBed.resetTestingModule()
    expect(render(['work']).element.textContent).toContain('แท็ก: งาน')
    TestBed.resetTestingModule()
    const { element } = render(['work', 'trip'])
    expect(element.textContent).toContain('2 แท็ก')
    expect(element.textContent).not.toContain('งาน')
  })

  it('ticks several tags; "ไม่มีแท็ก" goes alone; only "ดูรายงาน" applies', () => {
    const { fixture, filter } = render(['work'])
    filter.show()
    filter.toggle('trip')
    expect(filter.draft()).toEqual(['work', 'trip'])
    filter.toggle('work')
    expect(filter.draft()).toEqual(['trip'])
    filter.toggle(TAG_NONE)
    expect(filter.draft()).toEqual([TAG_NONE])
    filter.toggle('claim')
    expect(filter.draft()).toEqual(['claim'])
    expect(fixture.componentInstance.chosen()).toBeNull()
    filter.apply()
    expect(fixture.componentInstance.chosen()).toEqual(['claim'])
    expect(filter.open()).toBe(false)
  })

  it('clears every tag with ✕', () => {
    const { fixture, element } = render(['work', 'trip'])
    element.querySelector<HTMLButtonElement>(`[aria-label="${th.tags.clearFilter}"]`)?.click()
    expect(fixture.componentInstance.chosen()).toEqual([])
  })
})
