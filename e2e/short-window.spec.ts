import { expect, test, type Page } from '@playwright/test'
import { chinaApartmentPlan } from '../src/mockups/chinaApartment'
import { encodePlanToHash } from '../src/sharePlan'

/**
 * A laptop browser window is short: about 1160 × 693 once the browser has its
 * own bars. There the 3D picture had 51% of the screen under a stack of five
 * half-empty bars, while every gate, all of them taller, stayed green.
 */
test.use({ actionTimeout: 30_000 })
test.describe.configure({ timeout: 120_000 })

const modelShare = (page: Page) => page.locator('.spatial-model').evaluate(el => {
  const r = el.getBoundingClientRect()
  return r.width * r.height / (innerWidth * innerHeight)
})
const open = async (page: Page, width: number, height: number, view: string) => {
  await page.setViewportSize({ width, height })
  await page.goto('/?studio=1#plan=' + encodePlanToHash(chinaApartmentPlan))
  await page.getByRole('button', { name: view, exact: true }).click()
}

for (const [width, height, spatial, renders] of [[1160, 693, .64, .70], [1440, 900, .70, .75], [390, 844, .50, .60]] as const) {
  test(`the model gets the screen at ${width}x${height}`, async ({ page }) => {
    for (const [view, least] of [['Spatial', spatial], ['Renders', renders]] as const) {
      await open(page, width, height, view)
      await expect(page.locator('.spatial-model')).toBeVisible({ timeout: 60_000 })
      await expect.poll(() => modelShare(page), { message: `${view} model share` }).toBeGreaterThan(least)
    }
  })
}

test('a short window shows every picture control in one row', async ({ page }) => {
  await open(page, 1160, 693, 'Renders')
  await expect(page.locator('.study-launchers')).toBeVisible({ timeout: 60_000 })
  const middles = await page.locator('.spatial-bottom').evaluate(el => ['.render-navigation', '.sun-scrubber', '.study-launchers']
    .map(s => { const r = el.querySelector(s)!.getBoundingClientRect(); return r.y + r.height / 2 }))
  expect(Math.max(...middles) - Math.min(...middles), 'one row').toBeLessThanOrEqual(3)
  expect((await page.locator('.spatial-bottom').boundingBox())!.height).toBeLessThanOrEqual(48)
  // Every picture is reachable, and the row survives the change of picture.
  for (const name of ['Massing', 'Sun diagram', 'Photo references', 'Your space']) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true')
  }
})

test('selecting a room does not move the drawing, and its tools stay reachable', async ({ page }) => {
  await open(page, 1160, 693, 'Plan')
  const drawing = page.locator('.plan-viewport')
  const rooms = page.locator('.plan-room-key button')
  await rooms.nth(1).click()
  const remove = page.getByRole('button', { name: 'Delete room', exact: true })
  await expect(remove).toBeVisible()
  expect(await remove.evaluate(el => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }), 'delete is not cut off').toBe(true)
  const selected = await drawing.boundingBox()
  await page.keyboard.press('Escape')
  await expect(remove).toBeHidden()
  expect(await drawing.boundingBox()).toEqual(selected)
  const chip = (await page.locator('.scale-chip .ruler-arm').boundingBox())!
  await rooms.nth(1).click()
  expect((await page.locator('.contextual-action-bar').boundingBox())!.x, 'scale and size do not collide').toBeGreaterThan(chip.x + chip.width)
})

test('selecting a door or a piece of furniture does not shrink the work', async ({ page }) => {
  await open(page, 1160, 693, 'Plan')
  const drawing = page.locator('.plan-viewport')
  const before = await drawing.boundingBox()
  // A selected room's resize handles sit on its walls, over its windows.
  await page.keyboard.press('Escape')
  await expect(page.locator('.canvas-selection')).toHaveCount(0)
  await page.getByRole('button', { name: 'Select', exact: true }).click()
  await page.locator('.opening-door').nth(1).click()
  await expect(page.getByRole('button', { name: 'Delete opening', exact: true })).toBeVisible()
  await expect(page.locator('.furniture-chip')).toHaveCount(0)
  expect(await drawing.boundingBox()).toEqual(before)

  await page.getByRole('button', { name: 'Spatial', exact: true }).click()
  const model = page.locator('.spatial-model')
  await expect(model).toBeVisible({ timeout: 60_000 })
  const height = (await model.boundingBox())!.height
  await page.getByLabel('Furniture in 3D', { exact: true }).selectOption({ index: 1 })
  await expect(page.getByRole('button', { name: 'Rotate furniture', exact: true })).toBeVisible()
  expect((await model.boundingBox())!.height).toBeGreaterThanOrEqual(height - 1)

  await page.getByRole('button', { name: 'Plan', exact: true }).click()
  await expect(page.locator('.canvas-selection .furniture-chip')).toBeVisible()
  expect(await drawing.boundingBox()).toEqual(before)
})
