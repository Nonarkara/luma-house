import { expect, test, type Page } from '@playwright/test'
import { encodePlanToHash } from '../src/sharePlan'
import type { PlanState } from '../src/types'

const plan: PlanState = {
  site: { w: 10, h: 8, unit: 1 },
  rooms: [{ id: 'room', name: 'Sun room', kind: 'living', x: 20, y: 20, w: 60, h: 60, wallHeight: 3 }],
  openings: [{ id: 'window', type: 'window', x: 50, y: 80, rotation: 0, sillHeightM: 0.9, heightM: 1.4, widthM: 2 }],
  furniture: [], systems: { solar: false, lighting: false, climate: false, insulation: false },
}
async function openModel(page: Page) {
  await page.goto('/#plan=' + encodePlanToHash(plan))
  await page.getByRole('button', { name: 'Spatial', exact: true }).click()
  await expect(page.locator('.spatial3d-shell canvas')).toBeVisible({ timeout: 20000 })
  const adjust = page.getByRole('button', { name: 'Adjust', exact: true })
  if (await adjust.isVisible()) await adjust.click()
}
const hour = (page: Page) => page.locator('.sun-scrubber > span').first().innerText()

test('a day plays forward, pauses where it is and leaves the drawing alone', async ({ page }) => {
  await openModel(page)
  const link = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([key]) => key.includes('plan'))))
  await expect.poll(link).toContain('Sun room')
  const saved = await link(), before = await hour(page)
  await page.getByRole('button', { name: 'Play day', exact: true }).click()
  await expect.poll(() => hour(page)).not.toBe(before)
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  const paused = await hour(page)
  await page.waitForTimeout(400)
  expect(await hour(page)).toBe(paused)
  expect(await link()).toBe(saved)
})

test('whole-day sun changes the figure, the floor and the legend together', async ({ page }) => {
  await openModel(page)
  const metric = page.locator('.science-metric.is-primary'), canvas = page.locator('.spatial3d-shell canvas')
  await expect(metric).toContainText('Sunlit floor now')
  await page.waitForTimeout(500)
  const picture = await canvas.evaluate(el => (el as HTMLCanvasElement).toDataURL())
  const toggle = page.getByRole('button', { name: 'Whole day', exact: true }), model = page.locator('.spatial-model')
  const before = [await toggle.boundingBox(), await model.boundingBox()]
  await toggle.click()
  await expect(metric).toContainText('2 h+ sun')
  // Choosing the map must not move the switch or resize the model.
  expect([await toggle.boundingBox(), await model.boundingBox()]).toEqual(before)
  const legend = page.getByRole('figure', { name: /^Hours of sun, \d+ \w+$/ })
  await expect(legend.locator('li')).toHaveCount(5)
  await expect(page.locator('.spatial-sun-hud strong')).toContainText('Shadows at')
  await expect.poll(() => canvas.evaluate(el => (el as HTMLCanvasElement).toDataURL())).not.toBe(picture)
  await page.getByLabel('Sun time of day', { exact: true }).press('ArrowRight')
  await expect(metric).toContainText('Sunlit floor now')
})

test('wall height is edited beside the model, and nothing covers it', async ({ page }) => {
  await openModel(page)
  await page.getByRole('button', { name: 'Plan', exact: true }).click()
  await page.getByRole('button', { name: /^Sun room, / }).first().focus()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Spatial', exact: true }).click()
  const control = page.getByRole('group', { name: 'Sun room wall height' })
  await expect(control).toContainText('3.00 m')
  await control.getByRole('button', { name: 'Raise wall height' }).click()
  await expect(control).not.toContainText('3.00 m')
  const model = (await page.locator('.spatial-model').boundingBox())!, box = (await control.boundingBox())!
  expect(box.y).toBeGreaterThanOrEqual(model.y + model.height - 1)
  expect(await page.locator('.spatial-model button').count()).toBe(0)
})

test('taking a study picture ends playback and the whole-day map', async ({ page }) => {
  await openModel(page)
  await page.getByRole('button', { name: 'Whole day', exact: true }).click()
  await page.getByRole('button', { name: 'Saved views', exact: true }).click()
  await page.getByRole('button', { name: 'Close saved views', exact: true }).click()
  await expect(page.locator('.science-metric.is-primary')).toContainText('Sunlit floor now')
  await page.getByRole('button', { name: 'Play day', exact: true }).click()
  await page.getByRole('button', { name: 'Study sheet', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible({ timeout: 15000 })
  const held = await hour(page)
  await page.waitForTimeout(500)
  expect(await hour(page)).toBe(held)
})

test('the map on the plan is painted in the colours of its legend', async ({ page }) => {
  await openModel(page)
  await page.getByRole('button', { name: 'Plan', exact: true }).click()
  await page.getByRole('button', { name: /Live sun/ }).first().click()
  const adjust = page.getByRole('button', { name: 'Adjust', exact: true })
  if (await adjust.isVisible()) await adjust.click()
  await page.getByRole('button', { name: 'Whole day', exact: true }).click()
  const layer = page.locator('.floor-sun-layer[data-view="day"]')
  await expect(layer).toHaveCSS('opacity', '1')
  const [painted, legend] = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.floor-sun-layer')!
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    const colors = new Set<string>()
    for (let i = 0; i < data.length; i += 4) if (data[i + 3]) colors.add(`rgb(${data[i]}, ${data[i + 1]}, ${data[i + 2]})`)
    return [[...colors], [...document.querySelectorAll('.sun-legend i')].map(el => getComputedStyle(el).backgroundColor)]
  })
  expect(painted.length).toBeGreaterThan(1)
  painted.forEach(color => expect(legend).toContain(color))
})

test('with a room selected, the whole-day map still moves nothing', async ({ page }) => {
  await openModel(page)
  await page.getByRole('button', { name: 'Plan', exact: true }).click()
  await page.getByRole('button', { name: /^Sun room, / }).first().focus()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Spatial', exact: true }).click()
  const adjust = page.getByRole('button', { name: 'Adjust', exact: true })
  if (await adjust.isVisible()) await adjust.click()
  await expect(page.getByRole('group', { name: 'Sun room wall height' })).toBeVisible()
  const toggle = page.getByRole('button', { name: 'Whole day', exact: true }), model = page.locator('.spatial-model')
  const before = [await toggle.boundingBox(), await model.boundingBox()]
  await toggle.click()
  await expect(page.locator('.sun-legend')).toBeVisible()
  expect([await toggle.boundingBox(), await model.boundingBox()]).toEqual(before)
})
