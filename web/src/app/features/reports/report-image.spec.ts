import { fitText, imageFileName, imageScale, IMAGE_WIDTH, wrapText } from './report-image'

const measure = (text: string) => text.length

describe('report image helpers', () => {
  it('cuts a text to its width, a Thai letter with its marks', () => {
    expect(fitText('coffee', 4, measure)).toBe('cof…')
    expect(fitText('tea', 4, measure)).toBe('tea')
    // "น้ำ" is one letter with two marks: all of it or none.
    expect(fitText('กน้ำแข็ง', 3, measure)).toBe('ก…')
  })

  it('wraps between words and cuts the last line', () => {
    expect(wrapText('iced coffee', 7, 2, measure)).toEqual(['iced', 'coffee'])
    expect(wrapText('iced coffee', 20, 2, measure)).toEqual(['iced coffee'])
    expect(wrapText('iced coffee with milk', 7, 2, measure)).toEqual(['iced', 'coffee…'])
  })

  it('draws at 3x, less for a picture a phone could not draw', () => {
    expect(imageScale(600)).toBe(3)
    expect(imageScale(8000)).toBe(2)
    for (const height of [1000, 5000, 9000, 20000]) {
      const scale = imageScale(height)
      expect(height * scale).toBeLessThanOrEqual(16_000)
      expect(IMAGE_WIDTH * height * scale ** 2).toBeLessThanOrEqual(16_000_001)
    }
  })

  it('names the file in ASCII', () => {
    expect(imageFileName('2026-12-24')).toBe('tangpainai-report-2026-12-24.png')
  })
})
