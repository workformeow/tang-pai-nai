import { Component, inject } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { NonNullableFormBuilder } from '@angular/forms'
import { TranslocoTestingModule } from '@jsverse/transloco'
import th from '@/core/i18n/th.json'
import { STYLES } from '@/core/theme'
import type { StyleId } from '@/core/theme'
import { StylePicker } from './style-picker'

@Component({
  imports: [StylePicker],
  template: `<app-style-picker [control]="control" [styles]="styles" />`,
})
class Host {
  control = inject(NonNullableFormBuilder).control<StyleId>('liquid-glass')
  styles = STYLES
}

describe('StylePicker', () => {
  const render = () => {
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
    return fixture
  }

  it('shows one previewed radio per style under the สไตล์ legend, the current one checked', () => {
    const fixture = render()
    const element = fixture.nativeElement as HTMLElement
    expect(element.querySelector('legend')?.textContent).toContain(th.account.style)
    const radios = [...element.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
    expect(radios.map((radio) => radio.closest('label')?.textContent.trim())).toEqual([
      'Classic',
      'Liquid Glass',
    ])
    expect(radios.map((radio) => radio.checked)).toEqual([false, true])
    expect(element.querySelectorAll('.preview')).toHaveLength(2)
    expect(element.querySelector('.preview.glass')).not.toBeNull()
  })

  it('sets the control when a style is picked', () => {
    const fixture = render()
    const element = fixture.nativeElement as HTMLElement
    element.querySelectorAll<HTMLInputElement>('input[type="radio"]')[0].click()
    expect(fixture.componentInstance.control.value).toBe('classic')
  })
})
