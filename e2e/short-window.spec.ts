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
      await expect.poll(() => modelShare(page), { message: `${view} model share`, timeout: 30_000 }).toBeGreaterThan(least)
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

for (const [width, height] of [[360, 740], [390, 844], [768, 1024]] as const) {
  test(`what is selected takes the scale's place at ${width}x${height}, not the drawing's`, async ({ page }) => {
    await open(page, width, height, 'Plan')
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    const drawing = page.locator('.plan-viewport'), scale = page.locator('.scale-chip')
    await page.keyboard.press('Escape')
    await expect(scale).toBeVisible()
    const before = await drawing.boundingBox()
    const reachable = async (name: string) => {
      const button = page.getByRole('button', { name, exact: true })
      await expect(button).toBeVisible()
      expect(await button.evaluate(el => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }), `${name} is not cut off`).toBe(true)
      expect(await drawing.boundingBox(), `${name}: the drawing stays put`).toEqual(before)
      await expect(scale, 'nothing sits on top of the scale').toBeHidden()
      await page.keyboard.press('Escape')
      await expect(scale, 'the scale comes back').toBeVisible()
    }
    // A grip is a finger tall at any zoom, and a selected door keeps a middle to move it by.
    const door = page.locator('.opening-door').nth(1)
    // The box is laid out in whole pixels, then zoomed, so allow one of those.
    await expect.poll(async () => Math.abs((await door.boundingBox())!.height - 44), { message: 'grip height' }).toBeLessThanOrEqual(2)
    await door.click()
    expect(await door.evaluate(el => {
      const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
      return el.contains(hit) && !hit!.closest('.opening-handle')
    }), 'the middle moves it').toBe(true)
    await reachable('Delete opening')
    await page.locator('.furniture').first().click()
    await reachable('Remove furniture')
    await page.locator('.plan-room-key button').first().click()
    await reachable('Delete room')
  })
}

test('the steps and tools are as big as their words', async ({ page }) => {
  await open(page, 1160, 693, 'Plan')
  const cells = await page.locator('.journey-step, .toolbar-pill-btn, .room-options-launch, .split-launch').evaluateAll(all => all.map(el => {
    const range = document.createRange()
    range.selectNodeContents(el)
    const words = range.getBoundingClientRect(), box = el.getBoundingClientRect()
    return { name: el.textContent, height: box.height, ratio: box.height / words.height, cut: el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight }
  }))
  expect(cells.length).toBeGreaterThan(15)
  expect(cells.filter(c => c.cut || c.ratio > 1.6)).toEqual([])
  expect(new Set(cells.map(c => c.height)), 'one rule grid').toEqual(new Set([40]))
})

for (const [width, height] of [[360, 740], [768, 1024], [1160, 693]] as const) {
  test(`every handle of a selected room can be grabbed at ${width}x${height}`, async ({ page }) => {
    await open(page, width, height, 'Plan')
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    const key = page.locator('.plan-room-key button'), zoomOut = page.getByRole('button', { name: 'Zoom out', exact: true })
    for (const zoom of ['fitted', 'zoomed out']) {
      if (zoom === 'zoomed out') while (await zoomOut.isEnabled()) await zoomOut.click()
      for (let index = 0; index < await key.count(); index += 1) {
        await key.nth(index).click()
        const buried = () => page.locator('.room.is-selected .resize-handle').evaluateAll(all => all.length === 8 ? all.filter(el => {
          const r = el.getBoundingClientRect()
          return el !== document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        }).map(el => el.className) : ['no handles'])
        await expect.poll(buried, { message: `room ${index + 1} ${zoom}` }).toEqual([])
      }
    }
    // Pulling the east wall of room 3, which has a window in its middle, moves the wall.
    await key.nth(2).click()
    const room = page.locator('.room.is-selected'), before = (await room.boundingBox())!
    const r = (await room.locator('.handle-e').boundingBox())!
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
    await page.mouse.down()
    await page.mouse.move(r.x + r.width / 2 - 24, r.y + r.height / 2, { steps: 6 })
    await page.mouse.up()
    await expect.poll(async () => (await page.locator('.room.is-selected').boundingBox())!.width).toBeLessThan(before.width - 5)
  })
}

for (const [width, height] of [[360, 740], [390, 844]] as const) {
  test(`a tap lands on the thing it is aimed at, at ${width}x${height}`, async ({ page }) => {
    await open(page, width, height, 'Plan')
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    await page.keyboard.press('Escape')
    await expect(page.locator('.plan-viewport')).toBeVisible()
    // Every piece answers at its middle, also the desk right under a window.
    const missed = () => page.locator('.furniture').evaluateAll(all => all.filter(el => {
      const r = el.getBoundingClientRect()
      return !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    }).map(el => el.getAttribute('aria-label')))
    await expect.poll(missed).toEqual([])
    // A selected window's two grips are its own, never the window next to it.
    const windows = page.locator('.opening-window')
    for (const index of [0, 1]) {
      const r = (await windows.nth(index).boundingBox())!
      await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2)
      await expect(windows.nth(index)).toHaveClass(/is-selected/)
      expect(await windows.nth(index).evaluate(el => [...el.querySelectorAll('.opening-handle')].every(handle => {
        const h = handle.getBoundingClientRect()
        return handle === document.elementFromPoint(h.x + h.width / 2, h.y + h.height / 2)
      })), `window ${index + 1} owns its grips`).toBe(true)
    }
  })
}

for (const [width, height] of [[360, 740], [390, 844], [768, 1024]] as const) {
  test(`selecting furniture in 3D leaves the model its height at ${width}x${height}`, async ({ page }) => {
    await open(page, width, height, 'Spatial')
    const model = page.locator('.spatial-model')
    await expect(model).toBeVisible({ timeout: 60_000 })
    const before = (await model.boundingBox())!.height
    await page.getByLabel('Furniture in 3D', { exact: true }).selectOption({ index: 1 })
    await expect(page.getByRole('button', { name: 'Rotate furniture', exact: true })).toBeVisible()
    expect((await model.boundingBox())!.height).toBeGreaterThanOrEqual(before - 1)
  })
}

test('beside the plan, the 3D tools take one row', async ({ page }) => {
  await open(page, 1160, 693, 'Plan')
  await page.getByRole('button', { name: 'Plan + 3D' }).click()
  const tools = page.locator('.plan-split-3d .spatial-toolbar')
  await expect(tools).toBeVisible({ timeout: 60_000 })
  expect((await tools.boundingBox())!.height).toBeLessThanOrEqual(40)
  // Nothing was dropped: the last tool is a scroll away.
  await page.getByLabel('3D section cut height', { exact: true }).scrollIntoViewIfNeeded()
  await expect(page.getByLabel('3D section cut height', { exact: true })).toBeInViewport()
})

for (const view of ['Spatial', 'Renders'] as const) {
  test(`every 3D control on a phone is a finger tall in ${view}`, async ({ page }) => {
    await open(page, 360, 740, view)
    await expect(page.locator('.spatial-model')).toBeVisible({ timeout: 60_000 })
    const small = () => page.locator('.spatial3d-shell :is(.spatial-toolbar, .spatial-bottom-bar, .render-navigation) :is(button, select)').evaluateAll(all =>
      all.filter(el => el.getBoundingClientRect().height < 43.5).map(el => el.getAttribute('aria-label') ?? el.textContent))
    expect(await small()).toEqual([])
    if (view === 'Spatial') {
      await page.getByLabel('Furniture in 3D', { exact: true }).selectOption({ index: 1 })
      await expect(page.getByRole('button', { name: 'Rotate furniture', exact: true })).toBeVisible()
      expect(await small()).toEqual([])
      await page.getByRole('button', { name: 'Adjust', exact: true }).click()
      await expect(page.getByRole('button', { name: 'Whole day', exact: true })).toBeVisible()
      const low = await page.locator('.science-controls :is(button, summary):visible').evaluateAll(all => all.map(el => el.getBoundingClientRect()).map(r => [r.height, r.bottom]))
      expect(Math.min(...low.map(([tall]) => tall))).toBeGreaterThanOrEqual(43.5)
      // The last row is on screen, above the action bar.
      expect(Math.max(...low.map(([, bottom]) => bottom))).toBeLessThanOrEqual((await page.locator('.assistant-bar').boundingBox())!.y)
    }
  })
}

for (const [width, height] of [[360, 740], [402, 714], [768, 1024], [1160, 693]] as const) {
  test(`an overlap warning never moves the drawing under the finger at ${width}x${height}`, async ({ page }) => {
    await open(page, width, height, 'Plan')
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    await page.locator('.plan-room-key button').nth(3).click()
    const sheet = page.locator('.plan-viewport'), before = (await sheet.boundingBox())!.height
    const grip = (await page.locator('.room.is-selected .handle-s').boundingBox())!
    const x = grip.x + grip.width / 2, y = grip.y + grip.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - 40, { steps: 6 })
    // Pulling one wall leaves the others where they were: no false overlap.
    await expect(page.locator('.overlap-warning')).toHaveCount(0)
    await page.mouse.up()
    const east = (await page.locator('.room.is-selected .handle-e').boundingBox())!
    await page.mouse.move(east.x + east.width / 2, east.y + east.height / 2)
    await page.mouse.down()
    await page.mouse.move(east.x + east.width / 2 + 50, east.y + east.height / 2, { steps: 6 })
    await expect(page.locator('.overlap-warning')).toBeVisible()
    expect((await sheet.boundingBox())!.height, `${width}px`).toBe(before)
    await page.mouse.up()
    const trim = page.getByRole('button', { name: 'Trim the overlap' }), box = (await trim.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    await trim.click()
    await expect(page.locator('.overlap-warning')).toHaveCount(0)
    expect((await sheet.boundingBox())!.height, 'the result message').toBe(before)
  })
}
