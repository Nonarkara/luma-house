import { describe, expect, it } from 'vitest'
import { appendStrokePoint, clampRoom, clientToPercent, moveRoom, resizeRoom, scaleRoomFromCenter, snapOpeningToWall, strokeToRoomRect } from './geometry'
import type { Opening, Room } from '../types'

const base: Room = { id: 'r1', name: 'Test', kind: 'studio', x: 20, y: 20, w: 30, h: 30 }

describe('geometry', () => {
  it('keeps rooms inside the site when moving', () => {
    const moved = moveRoom(base, 80, 80, false)
    expect(moved.x + moved.w).toBeLessThanOrEqual(100)
    expect(moved.y + moved.h).toBeLessThanOrEqual(100)
    expect(moved.x).toBeGreaterThanOrEqual(0)
    expect(moved.y).toBeGreaterThanOrEqual(0)
  })

  it('resizes from the southeast corner', () => {
    const next = resizeRoom(base, 'se', 10, 5, false)
    expect(next.w).toBe(40)
    expect(next.h).toBe(35)
    expect(next.x).toBe(20)
    expect(next.y).toBe(20)
  })

  it('resizes from the northwest corner without flipping', () => {
    const next = resizeRoom(base, 'nw', 10, 10, false)
    expect(next.w).toBe(20)
    expect(next.h).toBe(20)
    expect(next.x).toBe(30)
    expect(next.y).toBe(30)
  })

  it('moves only the side that is pulled, even off the grid', () => {
    const room = { ...base, x: 18.75, y: 46.43, w: 28, h: 32.14 }
    const south = resizeRoom(room, 's', 0, -5, true)
    expect(south).toMatchObject({ x: 18.75, y: 46.43, w: 28 })
    expect(south.h).toBeLessThan(room.h)
    const west = resizeRoom(room, 'w', 5, 0, true)
    expect(west).toMatchObject({ y: 46.43, h: 32.14 })
    expect(west.x + west.w).toBeCloseTo(46.75, 9)
  })

  it('scales from center and clamps', () => {
    const next = scaleRoomFromCenter(base, 2, false)
    const clamped = clampRoom({ x: next.x, y: next.y, w: next.w, h: next.h })
    expect({ x: next.x, y: next.y, w: next.w, h: next.h }).toEqual(clamped)
    expect(next.w).toBeGreaterThan(base.w)
    expect(next.h).toBeGreaterThan(base.h)
  })

  it('leaves a room that is already smaller than the drawing floor alone', () => {
    // MIN_ROOM is a floor on how small a room may be *dragged*. A room whose
    // real length the user has stated may be smaller than that, and a later
    // move must not quietly inflate it back.
    const stated = clampRoom({ x: 40, y: 40, w: 6, h: 5 })
    expect(stated.w).toBe(6)
    expect(stated.h).toBe(5)
    expect(stated.x).toBe(40)
    expect(stated.y).toBe(40)
  })

  it('still floors a room that is dragged below the minimum', () => {
    const dragged = resizeRoom(base, 'se', 60, 60, false)
    expect(dragged.w).toBeGreaterThanOrEqual(12)
    expect(dragged.h).toBeGreaterThanOrEqual(12)
  })

  it('snaps a rough drawn loop to a clean grid rectangle', () => {
    const points = Array.from({ length: 40 }, (_, i) => {
      const t = (i / 40) * 2 * Math.PI
      return { x: 45 + 15 * Math.cos(t) + (i % 2) * 0.8, y: 42 + 12 * Math.sin(t) - (i % 3) * 0.5 }
    })
    const rect = strokeToRoomRect(points)
    expect(rect).not.toBeNull()
    expect(rect!.x % 1).toBe(0)
    expect(rect!.w).toBeGreaterThanOrEqual(28)
    expect(rect!.h).toBeGreaterThanOrEqual(22)
    expect(rect!.x + rect!.w).toBeLessThanOrEqual(100)
    expect(rect!.y + rect!.h).toBeLessThanOrEqual(100)
  })

  it('rejects taps and single lines as rooms', () => {
    expect(strokeToRoomRect([{ x: 10, y: 10 }, { x: 11, y: 10 }])).toBeNull()
    const line = Array.from({ length: 20 }, (_, i) => ({ x: 10 + i * 3, y: 20 + (i % 2) }))
    expect(strokeToRoomRect(line)).toBeNull()
  })

  it('reduces a dense pen stroke without overflowing the call stack', () => {
    const points = Array.from({ length: 200_000 }, (_, index) => ({
      x: 10 + (index % 70),
      y: 15 + (index % 60),
    }))
    expect(strokeToRoomRect(points)).toEqual({ x: 10, y: 15, w: 69, h: 59 })
  })

  it('bounds live stroke samples while preserving the newest point', () => {
    let points: Array<{ x: number; y: number }> = []
    for (let index = 0; index < 10_000; index += 1) {
      points = appendStrokePoint(points, { x: index, y: index % 100 })
    }
    expect(points.length).toBeLessThanOrEqual(512)
    expect(points[points.length - 1]).toEqual({ x: 9_999, y: 99 })
  })

  it('skips sub-threshold stroke samples so a jittery pointer does not fill the cap', () => {
    const points = appendStrokePoint(
      appendStrokePoint([{ x: 10, y: 10 }], { x: 10.05, y: 10.05 }),
      { x: 20, y: 24 },
    )
    expect(points).toEqual([{ x: 10, y: 10 }, { x: 20, y: 24 }])
  })

  it('ignores invalid stroke samples and keeps pointer coordinates finite', () => {
    expect(strokeToRoomRect([
      { x: Number.NaN, y: 10 },
      { x: 10, y: 10 },
      { x: 30, y: 40 },
    ])).toEqual({ x: 10, y: 10, w: 20, h: 30 })

    const zeroBounds = { left: 0, top: 0, width: 0, height: 0 } as DOMRect
    expect(clientToPercent(20, 20, zeroBounds)).toBeNull()

    const bounds = { left: 10, top: 20, width: 100, height: 200 } as DOMRect
    expect(clientToPercent(-50, 500, bounds)).toEqual({ x: 0, y: 100 })
  })

  it('snaps a nearby opening onto the closest wall with matching rotation', () => {
    const near: Opening = { id: 'w', type: 'window', x: 35, y: 22.5, rotation: 0 }
    const snapped = snapOpeningToWall(near, [base])
    expect(snapped.y).toBe(20) // north wall of base room
    expect(snapped.rotation).toBe(0)

    const nearWest: Opening = { id: 'w', type: 'window', x: 22, y: 35, rotation: 0 }
    const snappedWest = snapOpeningToWall(nearWest, [base])
    expect(snappedWest.x).toBe(20) // west wall
    expect(snappedWest.rotation).toBe(90)
  })

  it('leaves far-off openings untouched instead of teleporting them', () => {
    const far: Opening = { id: 'w', type: 'window', x: 80, y: 80, rotation: 0 }
    expect(snapOpeningToWall(far, [base])).toEqual(far)
  })
})
