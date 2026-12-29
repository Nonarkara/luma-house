import { expect, test } from '@playwright/test'
import { initialPlan } from '../src/plan'
import { CHINA_PROJECT_KEY } from '../src/mockups/chinaApartment'
import { encodePlanToHash } from '../src/sharePlan'

/**
 * Boarding-Pass Law (COMMUNICATION-HIERARCHY.md) & Bento Law (BENTO-LAW.md)
 * rendered gate on the entry sheet.
 *
 * Measures the rendered page at 390×844, 1024×800 and 1440×900:
 *  - Ranked elements (data-rank="1|2|3") are unique, visible in reading order
 *    on the first screen, and satisfy rank 1 > rank 2 >= rank 3.
 *  - No unranked text on the first screen out-shouts a ranked element.
 *  - Returning-user state (hasDrawing=true) moves data-rank="3" cleanly to
 *    "Continue your drawing".
 *  - Compartments carry non-empty content, positive geometry, balanced grid
 *    rows (no VOID), and zero clipped labels (CLIP).
 */

const VIEWPORTS = [
  [1440, 900],
  [1024, 800],
  [390, 844],
] as const

test.describe('communication hierarchy and bento discipline', () => {
  test('the entry sheet honours the boarding-pass rank order at all three widths', async ({ page }) => {
    for (const [width, height] of VIEWPORTS) {
      await page.setViewportSize({ width, height })
      await page.goto('/')
      await expect(page.locator('.assembly-guide[open]')).toBeVisible()
      await page.evaluate(() => document.fonts.ready)

      const report = await page.evaluate(() => {
        const dialog = document.querySelector('.assembly-guide[open]')!
        const rankOf = (n: string) => {
          const matches = Array.from(dialog.querySelectorAll(`[data-rank="${n}"]`)) as HTMLElement[]
          const el = matches[0] ?? null
          if (!el) return { count: 0, text: '', size: 0, top: 0, visible: false, onFirstScreen: false }
          const rect = el.getBoundingClientRect()
          const size = parseFloat(getComputedStyle(el).fontSize)
          return {
            count: matches.length,
            text: (el.textContent ?? '').trim(),
            size,
            top: Math.round(rect.top),
            visible: rect.width > 0 && rect.height > 0,
            onFirstScreen: rect.top >= 0 && rect.bottom <= window.innerHeight + 2,
          }
        }
        const r1 = rankOf('1')
        const r2 = rankOf('2')
        const r3 = rankOf('3')

        const minRanked = Math.min(r1.size, r2.size, r3.size)
        const offenders: Array<{ tag: string; size: number; text: string }> = []
        for (const el of Array.from(dialog.querySelectorAll('*')) as HTMLElement[]) {
          if (el.closest('svg')) continue
          if (el.hasAttribute('data-rank') || el.closest('[data-rank]')) continue
          const rect = el.getBoundingClientRect()
          if (rect.width <= 0 || rect.height <= 0 || rect.bottom > window.innerHeight + 2) continue
          const hasDirectText = Array.from(el.childNodes).some(
            (node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim().length > 0,
          )
          if (!hasDirectText) continue
          const size = parseFloat(getComputedStyle(el).fontSize)
          if (size > minRanked + 0.5) {
            offenders.push({ tag: el.tagName.toLowerCase(), size, text: (el.textContent ?? '').trim().slice(0, 40) })
          }
        }
        return { r1, r2, r3, offenders }
      })

      expect(report.r1.count, `exactly one rank 1 at ${width}px`).toBe(1)
      expect(report.r2.count, `exactly one rank 2 at ${width}px`).toBe(1)
      expect(report.r3.count, `exactly one rank 3 at ${width}px`).toBe(1)
      expect(report.r1.visible && report.r1.onFirstScreen, `rank 1 on first screen at ${width}px`).toBe(true)
      expect(report.r2.visible && report.r2.onFirstScreen, `rank 2 on first screen at ${width}px`).toBe(true)
      expect(report.r3.visible && report.r3.onFirstScreen, `rank 3 on first screen at ${width}px`).toBe(true)
      expect(report.r1.top, `rank 1 sits above rank 2 at ${width}px`).toBeLessThan(report.r2.top)
      expect(report.r2.top, `rank 2 sits above rank 3 at ${width}px`).toBeLessThan(report.r3.top)
      expect(report.r1.size, `rank 1 strictly larger than rank 2 at ${width}px`).toBeGreaterThan(report.r2.size)
      expect(report.r2.size, `rank 2 >= rank 3 at ${width}px`).toBeGreaterThanOrEqual(report.r3.size)
      expect(report.offenders, `no unranked text out-shouts ranked elements at ${width}px`).toEqual([])
    }

    // Returning user with a saved drawing: rank 3 moves exclusively to "Continue your drawing".
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('about:blank')
    await page.goto('/#plan=' + encodePlanToHash(initialPlan))
    await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}').rooms?.length, CHINA_PROJECT_KEY))
      .toBe(initialPlan.rooms.length)
    await page.goto('/')
    await expect(page.locator('.assembly-guide[open]')).toBeVisible()
    const returningRank3 = page.locator('.assembly-guide[open] [data-rank="3"]')
    await expect(returningRank3).toHaveCount(1)
    await expect(returningRank3).toContainText('Continue your drawing')
    await expect(page.getByRole('button', { name: /Start from a blank page/ })).not.toHaveAttribute('data-rank')
  })

  test('the entry sheet compartments fit their food without voids or clipped labels', async ({ page }) => {
    for (const [width, height] of VIEWPORTS) {
      await page.setViewportSize({ width, height })
      await page.goto('/')
      await expect(page.locator('.assembly-guide[open]')).toBeVisible()
      await page.evaluate(() => document.fonts.ready)

      const bento = await page.evaluate(() => {
        const dialog = document.querySelector('.assembly-guide[open]')!
        const specValues = Array.from(dialog.querySelectorAll('.guide-spec-row dd')) as HTMLElement[]
        const emptySpecValues = specValues.filter((el) => {
          const r = el.getBoundingClientRect()
          return (el.textContent ?? '').trim().length === 0 || r.width <= 0 || r.height <= 0
        }).length

        const stepCells = Array.from(dialog.querySelectorAll('.guide-step')) as HTMLElement[]
        const emptySteps = stepCells.filter((el) => {
          const r = el.getBoundingClientRect()
          const h2 = (el.querySelector('h2')?.textContent ?? '').trim()
          const p = (el.querySelector('p')?.textContent ?? '').trim()
          return r.width <= 0 || r.height <= 0 || h2.length === 0 || p.length === 0
        }).length

        // Check grid column division (no orphan/void trailing cell in 4-item grids).
        const colsOf = (selector: string) => {
          const el = dialog.querySelector(selector) as HTMLElement | null
          if (!el) return 0
          return getComputedStyle(el).gridTemplateColumns.split(/\s+/).filter(Boolean).length
        }
        const specCols = colsOf('.guide-spec')
        const stepCols = colsOf('.guide-instructions')

        const clipped: string[] = []
        for (const el of Array.from(dialog.querySelectorAll('h1, .guide-lead, .guide-entry button, .guide-spec dt, .guide-spec dd, .guide-step h2, .guide-step p')) as HTMLElement[]) {
          if (el.scrollWidth > el.clientWidth + 2) {
            clipped.push(`${el.tagName.toLowerCase()}: ${(el.textContent ?? '').trim().slice(0, 30)}`)
          }
        }
        const headerH = dialog.querySelector('.guide-header')!.getBoundingClientRect().height
        return {
          specCount: specValues.length,
          emptySpecValues,
          stepCount: stepCells.length,
          emptySteps,
          specOrphan: specCols > 0 ? specValues.length % specCols : 0,
          stepOrphan: stepCols > 0 ? stepCells.length % stepCols : 0,
          clipped,
          headerH: Math.round(headerH),
          overflowX: dialog.scrollWidth - dialog.clientWidth,
        }
      })

      expect(bento.specCount, `title block has 4 computed values at ${width}px`).toBe(4)
      expect(bento.emptySpecValues, `every spec value is non-empty and visible at ${width}px`).toBe(0)
      expect(bento.stepCount, `instruction band has 4 steps at ${width}px`).toBe(4)
      expect(bento.emptySteps, `every step has visible title and body at ${width}px`).toBe(0)
      expect(bento.specOrphan, `title block grid leaves no trailing void cell at ${width}px`).toBe(0)
      expect(bento.stepOrphan, `instruction grid leaves no trailing void cell at ${width}px`).toBe(0)
      expect(bento.clipped, `no clipped labels at ${width}px`).toEqual([])
      expect(bento.headerH, `header stays compact at ${width}px`).toBeLessThanOrEqual(72)
      expect(bento.overflowX, `no horizontal overflow at ${width}px`).toBeLessThanOrEqual(1)
    }
  })
})
