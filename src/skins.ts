export const skins = {
  'peach-pond': {
    name: '桃桃池塘',
    image: '/skins/peach-pond.svg',
    colors: {
      paper: '#fff8ee', ink: '#382c38', muted: '#6b5964', overflow: '#857382',
      trim: '#e8d4cc', hero: '#f9e2d9', accent: '#a23b52', onAccent: '#ffffff',
      select: '#f4dce5', restBg: '#dceadd', restInk: '#315d45', hover: '#faeae6', light: '#fff8e9', shade: '#a85c6c',
    },
    motion: { wave: 20, highlight: 0.66 },
  },
  'moon-tide': {
    name: '月屿夜潮',
    image: '/skins/moon-tide.svg',
    colors: {
      paper: '#172d38', ink: '#f4eddd', muted: '#c0d6d4', overflow: '#a4bcc0',
      trim: '#45616a', hero: '#254654', accent: '#f2cb80', onAccent: '#23303a',
      select: '#385966', restBg: '#264d4c', restInk: '#b6efe0', hover: '#2a4651', light: '#c5f0ef', shade: '#091b2b',
    },
    motion: { wave: 16, highlight: 0.48 },
  },
  'milk-family': {
    name: '奶家人',
    image: '/skins/milk-family/background.svg',
    colors: {
      paper: '#fffaec', ink: '#383129', muted: '#68573a', overflow: '#86795e',
      trim: '#e6d8ad', hero: '#fae8a9', accent: '#8b5337', onAccent: '#ffffff',
      select: '#f5e3c1', restBg: '#e5edce', restInk: '#3e5b36', hover: '#faf0d6', light: '#fff9e3', shade: '#a87650',
    },
    motion: { wave: 18, highlight: 0.58 },
  },
} as const

export type SkinId = keyof typeof skins
export const defaultSkin: SkinId = 'peach-pond'

export function isSkin(value: unknown): value is SkinId {
  return typeof value === 'string' && Object.hasOwn(skins, value)
}
