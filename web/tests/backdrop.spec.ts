import { expect, test } from './support/fixtures'

// Liquid Glass's backdrop (docs/features/style.md rules 4 and 8): text sits right on it, so its
// strength is capped by what stays readable. Checked where the shade is at its strongest.

const PALETTES = ['midnight-gold', 'indigo-night', 'gold-coin', 'plum']

test('keeps text on the backdrop readable in every theme and mode', async ({
  page,
  withBook: _book,
}) => {
  for (const palette of PALETTES) {
    for (const mode of ['light', 'dark']) {
      const contrast = await page.evaluate(
        ([id, look]) => {
          const root = document.documentElement
          root.dataset['palette'] = id
          root.classList.toggle('dark', look === 'dark')
          const context = document.createElement('canvas').getContext('2d', {
            willReadFrequently: true,
          })
          if (!context) throw new Error('no canvas')
          const token = (name: string) => getComputedStyle(root).getPropertyValue(name)
          /** WCAG relative luminance of `color` painted over what is there already. */
          const paint = (color: string, alpha = 1): number => {
            context.globalAlpha = alpha
            context.fillStyle = color
            context.fillRect(0, 0, 1, 1)
            const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((value) => {
              const part = value / 255
              return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
            })
            return 0.2126 * r + 0.7152 * g + 0.0722 * b
          }
          const strength = Number(getComputedStyle(document.body, '::before').opacity)
          paint(token('--background'))
          const backdrop = paint(token('--shade'), strength)
          const against = (name: string) => {
            const text = paint(token(name))
            return (Math.max(text, backdrop) + 0.05) / (Math.min(text, backdrop) + 0.05)
          }
          return {
            strength,
            muted: against('--muted-foreground'),
            expense: against('--expense'),
          }
        },
        [palette, mode]
      )
      const where = `${palette}, ${mode}`
      expect(contrast.strength, `${where}: the backdrop shows`).toBeGreaterThan(0)
      // WCAG AA: 4.5 for the small labels, 3 for the total (24px bold).
      expect(contrast.muted, `${where}: small labels`).toBeGreaterThanOrEqual(4.5)
      expect(contrast.expense, `${where}: the total below zero`).toBeGreaterThanOrEqual(3)
    }
  }
})
