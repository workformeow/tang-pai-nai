import { TestBed } from '@angular/core/testing'
import { STYLES, ThemeService } from './theme.service'

describe('ThemeService style', () => {
  const root = document.documentElement
  const make = () => {
    const service = TestBed.inject(ThemeService)
    TestBed.tick()
    return service
  }

  beforeEach(() => {
    localStorage.clear()
    delete root.dataset['style']
  })

  it('defaults to Liquid Glass and sets data-style on <html>', () => {
    const service = make()
    expect(service.style()).toBe('liquid-glass')
    expect(root.dataset['style']).toBe('liquid-glass')
  })

  it('keeps Classic once chosen, and forgets the key for the default', () => {
    const service = make()
    service.setStyle('classic')
    TestBed.tick()
    expect(root.dataset['style']).toBe('classic')
    expect(localStorage.getItem('tpn-style')).toBe('classic')
    service.setStyle('liquid-glass')
    TestBed.tick()
    expect(root.dataset['style']).toBe('liquid-glass')
    expect(localStorage.getItem('tpn-style')).toBeNull()
  })

  it('reads a saved Classic and ignores an unknown value', () => {
    localStorage.setItem('tpn-style', 'classic')
    expect(make().style()).toBe('classic')
    TestBed.resetTestingModule()
    localStorage.setItem('tpn-style', 'neon')
    expect(make().style()).toBe('liquid-glass')
  })

  it('lists Classic first in the picker', () => {
    expect(STYLES.map((style) => style.id)).toEqual(['classic', 'liquid-glass'])
  })
})
