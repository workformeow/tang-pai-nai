import { Component, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { LongPress } from './long-press'

@Component({
  imports: [LongPress],
  template: `<button
    type="button"
    [appLongPress]="on()"
    (longPressed)="pressed = pressed + 1"
    (click)="clicked = clicked + 1"
  >
    Row
  </button>`,
})
class Host {
  on = signal(true)
  pressed = 0
  clicked = 0
}

describe('LongPress', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const setup = () => {
    const fixture = TestBed.createComponent(Host)
    fixture.detectChanges()
    const host = fixture.componentInstance
    const button = (fixture.nativeElement as HTMLElement).querySelector('button')!
    // jsdom has no PointerEvent: a MouseEvent of the same type carries what the directive reads.
    const pointer = (type: string, x = 10, y = 10) => {
      button.dispatchEvent(
        new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y })
      )
    }
    return { fixture, host, button, pointer }
  }

  it('fires after half a second held still, and swallows the click that ends the press', () => {
    const { host, button, pointer } = setup()
    pointer('pointerdown')
    vi.advanceTimersByTime(499)
    expect(host.pressed).toBe(0)
    vi.advanceTimersByTime(1)
    expect(host.pressed).toBe(1)
    pointer('pointerup')
    button.click()
    expect(host.clicked).toBe(0)
    // The next tap is a tap again.
    button.click()
    expect(host.clicked).toBe(1)
  })

  it('leaves a short tap alone', () => {
    const { host, button, pointer } = setup()
    pointer('pointerdown')
    vi.advanceTimersByTime(200)
    pointer('pointerup')
    button.click()
    vi.advanceTimersByTime(1000)
    expect(host.pressed).toBe(0)
    expect(host.clicked).toBe(1)
  })

  it('treats a move of more than 10px as a scroll', () => {
    const { host, pointer } = setup()
    pointer('pointerdown', 10, 10)
    pointer('pointermove', 10, 25)
    vi.advanceTimersByTime(1000)
    expect(host.pressed).toBe(0)
  })

  it('does nothing while turned off', () => {
    const { fixture, host, pointer } = setup()
    host.on.set(false)
    fixture.detectChanges()
    pointer('pointerdown')
    vi.advanceTimersByTime(1000)
    expect(host.pressed).toBe(0)
  })
})
