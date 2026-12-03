import type { Direction } from './calendar.ts'

export const dragStart = 8
export const commitAt = 0.30

export function dragMode(dx: number, dy: number) {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < dragStart) return 'pending'
  return Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical'
}

export function dragProgress(dx: number, width: number) {
  return Math.min(Math.abs(dx) / Math.max(1, width), 1)
}

export function liftAt(progress: number) {
  return Math.sin(Math.PI * progress)
}

export function sheetOffset(direction: Direction, progress: number, preview: boolean) {
  return direction * ((preview ? 1 : 0) - progress) * 360
}

export function silkOffset(height: number, direction: Direction, progress: number, wave: number) {
  const phase = height * Math.PI * 2.15 - progress * Math.PI * 1.6
  return direction * wave * liftAt(progress) * Math.sin(phase)
}

export function revealShape(direction: Direction, progress: number, wave: number) {
  const edge = (direction === 1 ? 1 - progress : progress) * 360
  const bend = wave * liftAt(progress) * direction
  const curve = [
    'M', edge, 0,
    'C', edge + bend * 1.8, 55, edge - bend * 2.3, 103, edge - bend * 0.5, 159,
    'S', edge + bend * 1.65, 258, edge, 315,
  ].join(' ')
  const outside = direction === 1 ? 361 : -1
  return { curve, fill: curve + ' H ' + outside + ' V 0 Z' }
}
