import { Component, inject } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { NonNullableFormBuilder } from '@angular/forms'
import { TranslocoTestingModule } from '@jsverse/transloco'
import th from '@/core/i18n/th.json'
import { PALETTES } from '@/core/theme'
import type { PaletteId } from '@/core/theme'
import { PalettePicker } from './palette-picker'

@Component({
  imports: [PalettePicker],
  template: `<app-palette-picker
    [control]="control"
    [palettes]="palettes"
    selectedLabel="Midnight Gold"
  />`,
})
class Host {
  control = inject(NonNullableFormBuilder).control<PaletteId>('midnight-gold')
  palettes = PALETTES
}

describe('PalettePicker', () => {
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

  it('is one row: the chosen name beside a swatch radio per theme, each named', () => {
    const element = render().nativeElement as HTMLElement
    expect(element.textContent).toContain('Midnight Gold')
    const radios = [...element.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
    expect(radios.map((radio) => radio.getAttribute('aria-label'))).toEqual(
      PALETTES.map((palette) => palette.label)
    )
    expect(radios[0]?.checked).toBe(true)
  })

  it('sets the control when a swatch is picked', () => {
    const fixture = render()
    const element = fixture.nativeElement as HTMLElement
    element.querySelector<HTMLInputElement>('input[aria-label="Plum"]')?.click()
    expect(fixture.componentInstance.control.value).toBe('plum')
  })
})
