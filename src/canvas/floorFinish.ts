import * as THREE from 'three'
import { WET_KINDS } from '../boq/interiorBoq'
import type { RoomKind } from '../types'

/** The same split the interior bill makes: wet rooms are tiled, dry rooms are boarded. */
export type FloorFinish = 'board' | 'tile' | 'paving'
export function floorFinish(kind: RoomKind): FloorFinish {
  return kind === 'terrace' ? 'paving' : WET_KINDS.has(kind) ? 'tile' : 'board'
}

/** One repeat of each finish, in metres, so boards and tiles are drawn at their real size. */
export const FINISH_REPEAT_M: Record<FloorFinish, [number, number]> = { board: [2.4, 0.72], tile: [1.2, 1.2], paving: [1.2, 1.2] }

const cache = new Map<FloorFinish, HTMLCanvasElement>()
function draw(finish: FloorFinish): HTMLCanvasElement {
  const known = cache.get(finish)
  if (known) return known
  const [w, h] = FINISH_REPEAT_M[finish], scale = 320
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale)
  const c = canvas.getContext('2d')!
  if (finish === 'board') {
    const tones = ['#cda97c', '#c49e70', '#d3b188', '#c8a375'], rows = 6, pitch = canvas.height / rows
    for (let row = 0; row < rows; row++) {
      const joint = canvas.width * ((row * 0.37) % 1)
      for (const [part, x] of [[0, joint - canvas.width], [1, joint]] as const) {
        c.fillStyle = tones[(row * 3 + part) % tones.length]
        c.fillRect(x, row * pitch, canvas.width, pitch)
      }
      c.fillStyle = '#8f6d47'
      c.fillRect(0, row * pitch, canvas.width, 2)
      c.fillRect(joint, row * pitch, 2, pitch)
    }
  } else {
    const count = 2, size = canvas.width / count
    const [field, alternate, joint] = finish === 'tile' ? ['#dcded9', '#d5d8d3', '#a9aea9'] : ['#bdb8ac', '#b5b0a3', '#8d897e']
    for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) {
      c.fillStyle = (x + y) % 2 ? alternate : field
      c.fillRect(x * size, y * size, size, size)
    }
    c.fillStyle = joint
    for (let i = 0; i < count; i++) { c.fillRect(i * size, 0, 3, canvas.height); c.fillRect(0, i * size, canvas.width, 3) }
  }
  cache.set(finish, canvas)
  return canvas
}

/** A texture for a floor of this size. The caller disposes it. */
export function finishTexture(finish: FloorFinish, widthM: number, depthM: number): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(draw(finish)), [w, h] = FINISH_REPEAT_M[finish]
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(widthM / w, depthM / h)
  texture.anisotropy = 8
  return texture
}
