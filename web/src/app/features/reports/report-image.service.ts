import { DOCUMENT, inject, Service } from '@angular/core'
import { CATEGORY_DEFAULT_ICON } from '@/core/category'
import { currencyFlagUrl } from '@/shared/components/currency-flag'
import { glyphColor, knownIcon, USER_ICONS } from '@/shared/components/icon-badge'
import { fitText, IMAGE_WIDTH, imageScale, wrapText } from './report-image'
import type { ReportImage } from './report-image'
import type { DayGroup, ShareRow } from './report-rows'

/** A drawn picture, and where its transactions start (CSS px from the top; null without). */
export interface DrawnImage {
  blob: Blob
  transactionsTop: number | null
}

/** The theme's colours and font, read from the page (owner's choice Q3: the theme in use). */
interface Look {
  background: string
  foreground: string
  card: string
  border: string
  muted: string
  mutedForeground: string
  income: string
  expense: string
  font: string
  /** The strength of a card's light, a hex alpha: less on a light page, where text is on it. */
  glow: string
}

interface TextStyle {
  size: number
  weight?: number
  color: string
  align?: 'left' | 'right' | 'center'
  /** Cut with "…" past this width. */
  width?: number
}

const PAGE = 16
const GAP = 12
const PAD = 16
const LEFT = PAGE + PAD
const RIGHT = IMAGE_WIDTH - PAGE - PAD

/** Draws the picture of a category report: from the data, not a screenshot, so no menus. */
@Service()
export class ReportImageService {
  private document = inject(DOCUMENT)

  async draw(image: ReportImage, withTransactions: boolean): Promise<DrawnImage> {
    const look = this.look()
    const pictures = await this.pictures(image, withTransactions)
    await this.loadFont(look, image, withTransactions)
    // The same painting twice: once to learn the height, once at its real size.
    const { height, transactionsTop } = new Painter(
      this.canvas(1, 1).context,
      look,
      pictures
    ).paint(image, withTransactions)
    const scale = imageScale(height)
    const { canvas, context } = this.canvas(
      Math.floor(IMAGE_WIDTH * scale),
      Math.floor(height * scale)
    )
    context.scale(scale, scale)
    context.fillStyle = look.background
    context.fillRect(0, 0, IMAGE_WIDTH, height)
    new Painter(context, look, pictures).paint(image, withTransactions)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) {
      throw new Error('The picture could not be encoded')
    }
    return { blob, transactionsTop }
  }

  private canvas(width: number, height: number) {
    const canvas = this.document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('No canvas on this device')
    }
    return { canvas, context }
  }

  private look(): Look {
    const style = getComputedStyle(this.document.documentElement)
    const token = (name: string) => style.getPropertyValue(`--${name}`).trim()
    return {
      background: token('background'),
      foreground: token('foreground'),
      card: token('card'),
      border: token('border'),
      muted: token('muted'),
      mutedForeground: token('muted-foreground'),
      income: token('income'),
      expense: token('expense'),
      font: getComputedStyle(this.document.body).fontFamily,
      glow: this.document.documentElement.classList.contains('dark') ? '59' : '33',
    }
  }

  /** A canvas doesn't wait for a font: load the letters it will draw first. */
  private async loadFont(look: Look, image: ReportImage, withTransactions: boolean) {
    const text = JSON.stringify(withTransactions ? image : { ...image, transactions: null })
    await Promise.all(
      [400, 600, 700].map(async (weight) =>
        this.document.fonts.load(`${weight} 16px ${look.font}`, text)
      )
    )
  }

  /** The glyphs (by `glyphKey`) and the flag; one that fails to load is left out. */
  private async pictures(image: ReportImage, withTransactions: boolean) {
    const badges = [
      image,
      ...(image.shares?.rows ?? []),
      ...(withTransactions
        ? image.transactions.days.flatMap((day) =>
            day.rows.map(({ item }) => ({ icon: item.categoryIcon, color: item.categoryColor }))
          )
        : []),
    ]
    const sources = new Map(
      badges.map(({ icon, color }) => [glyphKey(icon, color), glyphUrl(icon, color)])
    )
    const flag = currencyFlagUrl(image.currencyCode, 'rect')
    if (flag) {
      sources.set('flag', flag)
    }
    const pictures = new Map<string, HTMLImageElement>()
    await Promise.all(
      [...sources].map(async ([key, url]) => {
        const picture = this.document.createElement('img')
        picture.src = url
        try {
          await picture.decode()
          pictures.set(key, picture)
        } catch {
          // The name beside it says the same.
        }
      })
    )
    return pictures
  }
}

const iconName = (icon: string) => knownIcon(icon, CATEGORY_DEFAULT_ICON)
const glyphKey = (icon: string, color: string) => `${iconName(icon)} ${glyphColor(color)}`

/** The icon as an image of its own: its colour written in, and a size (Safari needs one). */
const glyphUrl = (icon: string, color: string): string => {
  const svg = USER_ICONS[iconName(icon)]
    .replace(/<svg[^>]*>/, (tag) =>
      tag.replace(/\s(?:width|height)="[^"]*"/g, '').replace('<svg', '<svg width="96" height="96"')
    )
    .replaceAll('currentColor', glyphColor(color))
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** Paints top to bottom; `y` is where the next block starts. */
class Painter {
  private y = PAGE

  constructor(
    private context: CanvasRenderingContext2D,
    private look: Look,
    private pictures: ReadonlyMap<string, HTMLImageElement>
  ) {}

  paint(image: ReportImage, withTransactions: boolean) {
    this.hero(image)
    if (image.shares) {
      this.shares(image.shares.heading, image.shares.rows)
    }
    let transactionsTop: number | null = null
    if (withTransactions) {
      transactionsTop = this.y
      this.caption(image.transactions.heading)
      for (const day of image.transactions.days) {
        this.day(day)
      }
      if (image.transactions.more) {
        this.caption(image.transactions.more)
      }
    }
    const small = { size: 12, color: this.look.mutedForeground }
    this.text('ตังค์ไปไหน', PAGE + 4, this.y, 18, small)
    this.text(image.asOf, IMAGE_WIDTH - PAGE - 4, this.y, 18, { ...small, align: 'right' })
    return { height: Math.ceil(this.y + 18 + PAGE), transactionsTop }
  }

  /** The page's card without what is only for its owner: the share of all spending, the change. */
  private hero(image: ReportImage): void {
    const { look } = this
    const x = LEFT + 56
    const width = RIGHT - x
    this.font(16, 600)
    const title = wrapText(image.name, width, 2, (text) => this.context.measureText(text).width)
    const height = PAD * 2 + title.length * 24 + (image.tag ? 20 : 0) + 22 + 42
    const top = this.y
    this.card(height, image.color)
    this.badge(image.icon, image.color, LEFT, top + PAD + 6, 44)
    let y = top + PAD
    for (const line of title) {
      this.text(line, x, y, 24, { size: 16, weight: 600, color: look.foreground })
      y += 24
    }
    if (image.tag) {
      this.text(image.tag, x, y, 20, { size: 12, weight: 600, color: look.foreground, width })
      y += 20
    }
    const muted = { size: 14, color: look.mutedForeground }
    const period = this.text(`${image.period} ·`, x, y, 22, { ...muted, width: width - 60 })
    let codeX = x + period + 5
    const flag = this.pictures.get('flag')
    if (flag) {
      this.context.drawImage(flag, codeX, y + 5, 16, 12)
      codeX += 21
    }
    this.text(image.currencyCode, codeX, y, 22, muted)
    y += 22
    const color = image.tone === 'plain' ? look.foreground : look[image.tone]
    this.font(30, 700)
    const size = Math.min(30, (30 * width) / this.context.measureText(image.amount).width)
    this.text(image.amount, x, y, 42, { size, weight: 700, color })
  }

  private shares(heading: string, rows: readonly ShareRow[]): void {
    const { context, look } = this
    const top = this.y
    this.card(12 + 21 + 10 + 12 + 4 + rows.length * 78)
    this.text(heading, LEFT, top + 12, 21, { size: 14, color: look.mutedForeground })
    // The bar split by category.
    const total = Math.max(
      1,
      rows.reduce((sum, row) => sum + row.amount, 0)
    )
    const width = RIGHT - LEFT
    context.save()
    this.round(LEFT, top + 43, width, 12, 6)
    context.clip()
    let x = LEFT
    for (const row of rows) {
      const part = (row.amount / total) * width
      const gap = row === rows.at(-1) ? 0 : 2
      context.fillStyle = row.color
      context.fillRect(x, top + 43, Math.max(1, part - gap), 12)
      x += part
    }
    context.restore()
    rows.forEach((row, index) => {
      const y = top + 59 + index * 78
      if (index > 0) {
        context.fillStyle = look.border
        context.fillRect(LEFT, y, width, 1)
      }
      this.badge(row.icon, row.color, LEFT, y + 19, 40)
      const textX = LEFT + 52
      const strong = { size: 16, weight: 500, color: look.foreground }
      const money = this.text(row.money, RIGHT, y + 11, 24, { ...strong, align: 'right' })
      this.text(row.name, textX, y + 11, 24, { ...strong, width: RIGHT - textX - money - 8 })
      this.fill(textX, y + 40, RIGHT - textX, 6, look.muted)
      this.fill(textX, y + 40, Math.max(6, ((RIGHT - textX) * row.size) / 100), 6, row.color)
      this.text(row.share, textX, y + 49, 18, { size: 12, color: look.mutedForeground })
    })
  }

  private day(day: DayGroup): void {
    const { look } = this
    const heights = day.rows.map(({ item }) => (item.note ? 58 : 52))
    let y = this.y
    this.card(60 + heights.reduce((sum, height) => sum + height, 0) + 6)
    const small = { size: 13, color: look.mutedForeground }
    this.text(day.number, LEFT, y + 12, 38, { size: 30, weight: 600, color: look.foreground })
    this.text(day.title, LEFT + 52, y + 13, 18, small)
    this.text(day.subtitle, LEFT + 52, y + 31, 18, small)
    this.text(day.total, RIGHT, y + 12, 38, {
      size: 16,
      weight: 600,
      color: look.foreground,
      align: 'right',
    })
    y += 60
    day.rows.forEach(({ item, amount, positive }, index) => {
      const height = heights[index]
      this.badge(item.categoryIcon, item.categoryColor, LEFT, y + (height - 40) / 2, 40)
      const color = positive ? look.income : look.expense
      const money = this.text(amount, RIGHT, y, height, { size: 16, color, align: 'right' })
      const x = LEFT + 52
      const width = RIGHT - x - money - 8
      const name = { size: 16, weight: 600, color: look.foreground, width }
      if (item.note) {
        this.text(item.categoryName, x, y + 6, 24, name)
        const note = item.note.replace(/\s+/g, ' ')
        this.text(note, x, y + 30, 21, { size: 14, color: look.mutedForeground, width })
      } else {
        this.text(item.categoryName, x, y, height, name)
      }
      y += height
    })
  }

  /** A muted line between cards. */
  private caption(text: string): void {
    const style = { size: 14, color: this.look.mutedForeground, align: 'center' } as const
    this.text(text, IMAGE_WIDTH / 2, this.y, 21, style)
    this.y += 21 + GAP
  }

  /** A card across the page at `y`, lit from its corner by `glow` (a user colour, `#rrggbb`). */
  private card(height: number, glow?: string): void {
    const { context, look } = this
    const width = IMAGE_WIDTH - PAGE * 2
    this.round(PAGE, this.y, width, height, 18)
    context.fillStyle = look.card
    context.fill()
    if (glow && /^#[0-9a-f]{6}$/i.test(glow)) {
      const light = context.createRadialGradient(LEFT + 22, this.y, 0, LEFT + 22, this.y, 240)
      light.addColorStop(0, `${glow}${look.glow}`)
      light.addColorStop(1, `${glow}00`)
      context.fillStyle = light
      context.fill()
    }
    context.strokeStyle = look.border
    context.lineWidth = 1
    context.stroke()
    this.y += height + GAP
  }

  private badge(icon: string, color: string, x: number, y: number, size: number): void {
    this.fill(x, y, size, size, color)
    const glyph = this.pictures.get(glyphKey(icon, color))
    if (glyph) {
      this.context.drawImage(glyph, x + size / 4, y + size / 4, size / 2, size / 2)
    }
  }

  /** A filled capsule (a circle when square). */
  private fill(x: number, y: number, width: number, height: number, color: string): void {
    this.round(x, y, width, height, height / 2)
    this.context.fillStyle = color
    this.context.fill()
  }

  private round(x: number, y: number, width: number, height: number, radius: number): void {
    this.context.beginPath()
    this.context.roundRect(x, y, width, height, radius)
  }

  private font(size: number, weight: number): void {
    this.context.font = `${weight} ${size}px ${this.look.font}`
  }

  /** One line centred in a box `height` tall from `top`; answers its width. */
  private text(value: string, x: number, top: number, height: number, style: TextStyle): number {
    const { context } = this
    this.font(style.size, style.weight ?? 400)
    const measure = (text: string) => context.measureText(text).width
    const text = style.width === undefined ? value : fitText(value, style.width, measure)
    context.fillStyle = style.color
    context.textAlign = style.align ?? 'left'
    context.fillText(text, x, top + height / 2 + style.size * 0.35)
    return measure(text)
  }
}
