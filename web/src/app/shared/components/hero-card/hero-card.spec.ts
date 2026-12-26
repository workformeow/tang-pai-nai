import { Component, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import type { ComponentFixture } from '@angular/core/testing'
import { HeroCard } from './hero-card'
import type { HeroFact } from './hero-card'

@Component({
  selector: 'app-hero-card-host',
  imports: [HeroCard],
  template: `<app-hero-card color="#15803d" [facts]="facts()"><p>top</p></app-hero-card>`,
})
class HeroCardHost {
  facts = signal<HeroFact[]>([])
}

describe('HeroCard', () => {
  let fixture: ComponentFixture<HeroCardHost>
  const card = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.tpn-hero')!
  const show = (count: number) => {
    fixture.componentInstance.facts.set(
      Array.from({ length: count }, (_, i) => ({ text: `${i}`, label: `label ${i}` }))
    )
    fixture.detectChanges()
    return [...card().querySelectorAll('dl')].map((line) => line.querySelectorAll('dt').length)
  }

  beforeEach(() => {
    fixture = TestBed.createComponent(HeroCardHost)
    fixture.detectChanges()
  })

  it('is lit by its colour and shows the projected top alone without facts', () => {
    expect(card().style.getPropertyValue('--hero-color')).toBe('#15803d')
    expect(card().textContent.trim()).toBe('top')
    expect(card().querySelector('dl')).toBeNull()
  })

  it('puts the facts two to a line', () => {
    expect(show(1)).toEqual([1])
    expect(show(2)).toEqual([2])
    expect(show(4)).toEqual([2, 2])
  })
})
