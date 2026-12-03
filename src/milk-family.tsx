import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'

export const milkFamily = [
  '奶蛙', '小奶蛙', '奶蛋', '豆奶', '奶豆', '奶鼠',
  '奶狗', '奶粉', '奶鸡', '奶猫', '奶鱼', '大耳奶兜',
] as const
export const laughTapCount = 3
export const laughTapGap = 750
export const laughDuration = 2700
export type MilkMood = 'idle' | 'gloom' | 'laugh'

const columns = 4
const rows = 3
const atlasUrls: Record<MilkMood, string> = {
  idle: '/skins/milk-family/idle.webp',
  gloom: '/skins/milk-family/gloom.webp',
  laugh: '/skins/milk-family/laugh.webp',
}
const atlases: Partial<Record<MilkMood, HTMLImageElement>> = {}

export function warmMilkFamily() {
  if (atlases.idle) return
  for (const [mood, url] of Object.entries(atlasUrls) as Array<[MilkMood, string]>) {
    const image = new Image()
    image.src = url
    atlases[mood] = image
  }
}

function tile(month: number) {
  const index = month - 1
  return { column: index % columns, row: Math.floor(index / columns) }
}

export function paintMilkCharacter(ctx: CanvasRenderingContext2D, month: number, mood: MilkMood) {
  const atlas = atlases[mood]
  if (!atlas?.complete || !atlas.naturalWidth) return
  const { column, row } = tile(month)
  const width = atlas.naturalWidth / columns
  const height = atlas.naturalHeight / rows
  ctx.drawImage(atlas, column * width, row * height, width, height, 232, 0, 76, 76)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '600 10px "Microsoft YaHei UI", sans-serif'
  ctx.fillStyle = '#5f5129'
  ctx.fillText(milkFamily[month - 1], 270, 79)
}

const moodLabel: Record<MilkMood, string> = { idle: '', gloom: '，工作日丧气', laugh: '，休息日大笑' }

export function MilkCharacter({ month, mood, interactive }: { month: number; mood: MilkMood; interactive: boolean }) {
  const [laughing, setLaughing] = useState(false)
  const clicks = useRef({ count: 0, last: 0 })
  const timer = useRef<number | undefined>(undefined)
  const name = milkFamily[month - 1]
  const shownMood = laughing ? 'laugh' : mood
  const { column, row } = tile(month)
  const style = {
    backgroundPosition: (column * 100 / (columns - 1)) + '% ' + (row * 100 / (rows - 1)) + '%',
    backgroundImage: 'url("' + atlasUrls[shownMood] + '")',
  } as CSSProperties

  useEffect(() => {
    warmMilkFamily()
    return () => window.clearTimeout(timer.current)
  }, [])

  function tap() {
    if (timer.current !== undefined) return
    const now = performance.now()
    clicks.current.count = now - clicks.current.last <= laughTapGap ? clicks.current.count + 1 : 1
    clicks.current.last = now
    if (clicks.current.count < laughTapCount) return
    clicks.current.count = 0
    setLaughing(true)
    timer.current = window.setTimeout(() => {
      timer.current = undefined
      setLaughing(false)
    }, laughDuration)
  }

  const contents = <>
    <span className="milk-sprite" style={style} aria-hidden="true"/>
    <span className="milk-name">{name}</span>
  </>

  return interactive
    ? <button type="button" className="milk-character" data-laughing={laughing} data-mood={shownMood}
        title={"连点三下逗笑" + name} aria-label={"连点三下逗笑" + name + moodLabel[mood]}
        onPointerDown={(event) => event.stopPropagation()} onClick={tap}>
        {contents}
      </button>
    : <div className="milk-character" data-mood={shownMood} aria-hidden="true">{contents}</div>
}
