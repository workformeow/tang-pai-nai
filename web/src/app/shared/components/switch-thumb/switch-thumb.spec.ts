import { Component, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { SwitchThumb } from './switch-thumb'

@Component({
  imports: [SwitchThumb],
  template: `<app-switch-thumb [sides]="3" [place]="place()" />`,
})
class Host {
  place = signal(-1)
}

describe('SwitchThumb', () => {
  const animate = vi.fn()
  const reduced = vi.fn(() => false)
  const setup = (place: number) => {
    const fixture = TestBed.createComponent(Host)
    const thumb = (fixture.nativeElement as HTMLElement).querySelector('app-switch-thumb')
    if (!(thumb instanceof HTMLElement)) {
      throw new Error('no thumb')
    }
    thumb.animate = animate
    const go = (to: number) => {
      fixture.componentInstance.place.set(to)
      fixture.detectChanges()
    }
    go(place)
    return { thumb, go }
  }

  beforeEach(() => {
    animate.mockReset()
    reduced.mockReturnValue(false)
    vi.stubGlobal('matchMedia', () => ({ matches: reduced() }))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('goes to the chosen side, and is still when it first shows', () => {
    const { thumb, go } = setup(1)
    expect(thumb.style.getPropertyValue('--place')).toBe('1')
    expect(thumb.style.getPropertyValue('--sides')).toBe('3')
    expect(animate).not.toHaveBeenCalled()
    go(2)
    expect(thumb.style.getPropertyValue('--place')).toBe('2')
    expect(animate).toHaveBeenCalledOnce()
  })

  it('hides while nothing is chosen, and shows still when something is', () => {
    const { thumb, go } = setup(-1)
    expect(thumb.hidden).toBe(true)
    go(0)
    expect(thumb.hidden).toBe(false)
    expect(animate).not.toHaveBeenCalled()
  })

  it('does not squeeze under reduced motion', () => {
    reduced.mockReturnValue(true)
    setup(0).go(1)
    expect(animate).not.toHaveBeenCalled()
  })
})
