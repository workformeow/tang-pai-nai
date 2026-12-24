/** How a file left the app; `cancelled` when the person closed the share sheet. */
export type Delivery = 'shared' | 'saved' | 'cancelled'

/**
 * Whether this device gets the system's share sheet for a file: phones do (Files, Drive, LINE…),
 * a computer just downloads.
 */
export const canShareFile = (document: Document, file: File): boolean => {
  const view = document.defaultView
  const navigator = view?.navigator
  // `matchMedia` may be missing (an embedded view, the test DOM).
  const media = view as Partial<Pick<Window, 'matchMedia'>> | null
  const coarse =
    typeof media?.matchMedia === 'function' && media.matchMedia('(pointer: coarse)').matches
  return (
    coarse && 'canShare' in (navigator ?? {}) && navigator?.canShare({ files: [file] }) === true
  )
}

/** Shares the file where the device can, else downloads it. Call it from a tap. */
export const deliverFile = async (document: Document, file: File): Promise<Delivery> => {
  if (canShareFile(document, file)) {
    try {
      await document.defaultView?.navigator.share({ files: [file], title: file.name })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return 'cancelled'
      }
      // Sharing refused (no user gesture left, policy): fall back to a download.
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.hidden = true
  // Attached while clicked: a detached link may lose its file name. Outside `<body>`, where an
  // open sheet listens for clicks beside it and would close.
  document.documentElement.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return 'saved'
}
