import { Component, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { rollCells } from './roll-cells'
import { RollingNumber } from './rolling-number'

describe('rollCells', () => {
  it('rolls nothing on the first value (doc example)', () => {
    expect(rollCells('1,250', null).some((cell) => cell.rolling)).toBe(false)
  })

  it('rolls only the changed digits (doc example)', () => {
    const cells = rollCells('1,240', rollCells('1,250', null))
    expect(cells.filter((cell) => cell.rolling).map((cell) => [cell.prev, cell.char])).toEqual([
      ['5', '4'],
    ])
  })

  it('keeps places counted from the right, so a longer number rolls in its new digit', () => {
    const cells = rollCells('10.00', rollCells('9.00', null))
    expect(cells.map((cell) => [cell.char, cell.prev, cell.rolling])).toEqual([
      ['1', null, true],
      ['0', '9', true],
      ['.', null, false],
      ['0', null, false],
      ['0', null, false],
    ])
  })

  it('makes a changed cell anew (a new key) and keeps an unchanged one', () => {
    const first = rollCells('12', null)
    const second = rollCells('13', first)
    expect(second[0].key).toBe(first[0].key)
    expect(second[1].key).not.toBe(first[1].key)
    // A change back rolls again, under yet another key.
    const third = rollCells('12', second)
    expect(new Set([first[1].key, second[1].key, third[1].key]).size).toBe(3)
  })

  it('staggers the changed cells left to right, capped', () => {
    const cells = rollCells('99999999', rollCells('11111111', null))
    expect(cells.map((cell) => cell.delay)).toEqual([0, 30, 60, 90, 120, 150, 180, 180])
  })
})

@Component({
  imports: [RollingNumber],
  template: '<app-rolling-number [value]="value()" />',
})
class Host {
  value = signal('-1,250.00')
}

describe('RollingNumber', () => {
  const setUp = async () => {
    const fixture = TestBed.createComponent(Host)
    fixture.detectChanges()
    await fixture.whenStable()
    return fixture
  }

  it('shows the value still at first, its text once', async () => {
    const fixture = await setUp()
    const element = fixture.nativeElement as HTMLElement
    expect(element.querySelector('.sr-only')?.textContent).toBe('-1,250.00')
    expect(element.querySelector('.roll')?.getAttribute('aria-hidden')).toBe('true')
    const glyphs = [...element.querySelectorAll('.roll-in')].map((glyph) =>
      glyph.getAttribute('data-char')
    )
    expect(glyphs.join('')).toBe('-1,250.00')
    // The text is in the page once (the glyphs are drawn in CSS).
    expect(element.textContent.trim()).toBe('-1,250.00')
    expect(element.querySelectorAll('.is-rolling')).toHaveLength(0)
  })

  it('rolls the changed digits when the value changes', async () => {
    const fixture = await setUp()
    fixture.componentInstance.value.set('-1,240.00')
    fixture.detectChanges()
    await fixture.whenStable()
    const element = fixture.nativeElement as HTMLElement
    const rolling = [...element.querySelectorAll('.is-rolling')]
    expect(rolling).toHaveLength(1)
    expect(rolling[0].querySelector('.roll-out')?.getAttribute('data-char')).toBe('5')
    expect(rolling[0].querySelector('.roll-in')?.getAttribute('data-char')).toBe('4')
    expect(element.querySelector('.sr-only')?.textContent).toBe('-1,240.00')
  })
})
