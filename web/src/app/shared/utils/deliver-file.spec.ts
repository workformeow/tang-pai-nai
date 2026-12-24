import { deliverFile } from './deliver-file'

describe('deliverFile', () => {
  const file = new File(['x'], 'report.png', { type: 'image/png' })
  let downloads: string[]
  let bodyClicks: number

  /** A phone whose share sheet does `share`. */
  const phone = (share: () => Promise<void>) => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    Object.assign(navigator, { canShare: () => true, share })
  }
  const countClick = () => bodyClicks++

  beforeEach(() => {
    downloads = []
    bodyClicks = 0
    URL.createObjectURL = () => 'blob:test'
    URL.revokeObjectURL = () => undefined
    document.documentElement.addEventListener('click', onClick)
    document.body.addEventListener('click', countClick, true)
  })
  const onClick = (event: Event) => {
    event.preventDefault()
    downloads.push((event.target as HTMLAnchorElement).download)
  }

  afterEach(() => {
    document.documentElement.removeEventListener('click', onClick)
    document.body.removeEventListener('click', countClick, true)
    vi.unstubAllGlobals()
    Reflect.deleteProperty(navigator, 'canShare')
    Reflect.deleteProperty(navigator, 'share')
  })

  it('downloads on a computer, with no click an open sheet would close on', async () => {
    expect(await deliverFile(document, file)).toBe('saved')
    expect(downloads).toEqual(['report.png'])
    expect(bodyClicks).toBe(0)
  })

  it('shares on a phone', async () => {
    phone(async () => Promise.resolve())
    expect(await deliverFile(document, file)).toBe('shared')
    expect(downloads).toEqual([])
  })

  it('does nothing more when the person cancels, and downloads when sharing is refused', async () => {
    phone(async () => Promise.reject(new DOMException('', 'AbortError')))
    expect(await deliverFile(document, file)).toBe('cancelled')
    expect(downloads).toEqual([])
    phone(async () => Promise.reject(new DOMException('', 'NotAllowedError')))
    expect(await deliverFile(document, file)).toBe('saved')
    expect(downloads).toEqual(['report.png'])
  })
})
