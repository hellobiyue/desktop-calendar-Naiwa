import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { addMonth, dayKey, monthOf } from './calendar.ts'
import type { Direction, Month } from './calendar.ts'
import { annualNotices, bundledMarks, cachedMarks, displayOptions, effectiveWorkMark, monthCells, parseAnnualNotice } from './holidays.ts'
import type { AnnualMarks, DateCell, DisplayOptions } from './holidays.ts'
import { SilkRenderer, warmClothImages } from './cloth.ts'
import type { ClothInput, ClothPages } from './cloth.ts'
import { defaultSkin, isSkin, skins } from './skins.ts'
import { MilkCharacter } from './milk-family.tsx'
import type { MilkMood } from './milk-family.tsx'
import type { SkinId } from './skins.ts'
import { commitAt, dragMode, dragProgress, liftAt, revealShape, sheetOffset, silkOffset } from './turn.ts'
import './style.css'

type Turn = ClothInput & { phase: 'drag' | 'settle' }
type Gesture = {
  id: number; x: number; y: number; date?: string
  mode: ReturnType<typeof dragMode>; target: HTMLDivElement; preview?: Turn
}
const weekdays = ['一', '二', '三', '四', '五', '六', '日']
const windowHandle = isTauri() ? getCurrentWindow() : null
const centralGrip = { gripX: 180, gripY: 157, pointerY: 157 }

function WindowDrag() {
  const action = useRef<{
    pointer: number; anchor: Promise<{ x: number; y: number } | null>; pending: boolean
  } | null>(null)

  return <div className="move-zone" title="拖动窗口"
    onPointerDown={(event) => {
      if (event.button !== 0 || !windowHandle) return
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      action.current = {
        pointer: event.pointerId, pending: false,
        anchor: invoke<{ x: number; y: number }>('window_drag_anchor').catch(() => null),
      }
    }}
    onPointerMove={(event) => {
      const active = action.current
      if (!active || active.pointer !== event.pointerId || active.pending) return
      active.pending = true
      requestAnimationFrame(async () => {
        try {
          const anchor = await active.anchor
          if (anchor && action.current === active) await invoke('follow_window_drag', { anchor })
        } finally {
          active.pending = false
        }
      })
    }}
    onPointerUp={() => { action.current = null }}
    onPointerCancel={() => { action.current = null }}
    onLostPointerCapture={() => { action.current = null }}>
    <span>桌面日历</span>
  </div>
}

function ClothSurface({ motion, pages }: { motion: Turn | null; pages: ClothPages | null }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<SilkRenderer | null>(null)
  const atlasKey = useRef('')

  useLayoutEffect(() => {
    const element = canvas.current!
    warmClothImages()
    function fallback() {
      delete element.dataset.active
      element.dataset.renderer = 'css'
    }
    try {
      renderer.current = new SilkRenderer(element)
    } catch {
      fallback()
    }
    function lost(event: Event) {
      event.preventDefault()
      renderer.current = null
      atlasKey.current = ''
      fallback()
    }
    function restored() {
      try {
        renderer.current = new SilkRenderer(element)
      } catch {
        fallback()
      }
    }
    element.addEventListener('webglcontextlost', lost)
    element.addEventListener('webglcontextrestored', restored)
    return () => {
      renderer.current?.destroy()
      element.removeEventListener('webglcontextlost', lost)
      element.removeEventListener('webglcontextrestored', restored)
    }
  }, [])

  useLayoutEffect(() => {
    const element = canvas.current!
    const scene = renderer.current
    if (!motion || !pages || !scene || motion.progress <= 0 || motion.progress >= 1) {
      delete element.dataset.active
      if (!motion) scene?.reset()
      return
    }
    const key = JSON.stringify(pages)
    if (key !== atlasKey.current) {
      scene.setPages(pages)
      atlasKey.current = key
    }
    scene.draw(motion, 1)
    element.dataset.active = 'true'
    element.dataset.renderer = 'webgl'
    let frame = 0
    let simulated = 0
    let lastStep = performance.now()
    const relax = (now: number) => {
      if (renderer.current !== scene) return
      const steps = Math.min(3, Math.floor((now - lastStep) / (1000 / 60)))
      if (steps > 0) {
        scene.draw(motion, steps)
        lastStep += steps * (1000 / 60)
        simulated += steps
      }
      if (simulated < 20) frame = requestAnimationFrame(relax)
    }
    frame = requestAnimationFrame(relax)
    return () => cancelAnimationFrame(frame)
  }, [motion, pages])

  return <canvas ref={canvas} className="cloth-canvas" aria-hidden="true"/>
}

function Glyph({ name }: { name: 'back' | 'next' | 'look' | 'menu' }) {
  const paths = {
    back: 'M10.5 4.5 7 8l3.5 3.5',
    next: 'M6 4.5 9.5 8 6 11.5',
    look: 'M8 2.5v3m0 5v3m-5.5-5.5h3m5 0h3 M8 5.5 10.5 8 8 10.5 5.5 8Z',
    menu: 'M3 5.5h10M3 10.5h10',
  }
  return <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
    <path d={paths[name]} fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
}

function moodForSelection(cells: DateCell[], selection: string, marks: AnnualMarks | undefined): MilkMood {
  const selected = cells.find((cell) => cell.inMonth && cell.key === selection)
  if (!selected) return 'idle'
  return effectiveWorkMark(selected, marks) === 'off' ? 'laugh' : 'gloom'
}

function Sheet({ month, cells, today, selection, skin, mood, selectionVersion, preview = false, select, motion }: {
  month: Month; cells: DateCell[]; today: string; selection: string; skin: SkinId; preview?: boolean; select: (date: string) => void
  motion: Turn | null; mood: MilkMood; selectionVersion: number
}) {
  const wave = skins[skin].motion.wave
  const offsetAt = (height: number) => motion ? silkOffset(height, motion.direction, motion.progress, wave) : 0
  const bendAt = (height: number) => motion ? {
    transform: 'translateX(' + offsetAt(height) + 'px)',
  } : undefined
  const slide = motion ? {
    transform: 'translate3d(' + sheetOffset(motion.direction, motion.progress, preview) + 'px,'
      + (-4 * liftAt(motion.progress)) + 'px,0)',
  } : undefined
  const heroBend = motion ? {
    transform: 'translateX(' + offsetAt(.15) + 'px) skewX(' + (offsetAt(.04) - offsetAt(.29)) * .5 + 'deg)',
  } : undefined
  return <div className="sheet" style={slide}>
    <div className="hero" style={heroBend}>
      <img className="illustration" src={skins[skin].image} alt="" draggable={false}/>
      {skin === 'milk-family' && <MilkCharacter key={month.year + '-' + month.month + '-' + selectionVersion}
        month={month.month} mood={mood} interactive={!preview && !motion}/>}
      <div className="month-title">
        <span className="year">{month.year} 年</span>
        <span className="month"><span>{String(month.month).padStart(2, '0')}</span> 月</span>
      </div>
    </div>
    <div className="weekdays" aria-hidden="true" style={bendAt(.33)}>
      {weekdays.map((day) => <span key={day}>{day}</span>)}
    </div>
    <div className="days" role={preview ? undefined : 'group'} aria-label={preview ? undefined : '日期'}>
      {Array.from({ length: 6 }, (_, row) => <div className="week" key={row} style={bendAt(.43 + row * .092)}>
      {cells.slice(row * 7, (row + 1) * 7).map((day) => {
        const current = day.key === today
        const selected = day.inMonth && day.key === selection
        const className = ['day', !day.inMonth && 'muted', current && 'today', selected && 'selected', day.caption && 'has-caption'].filter(Boolean).join(' ')
        const contents = <>
          <span className="day-number">{day.number}</span>
          {day.caption && <span className={day.festival ? 'day-caption festival' : 'day-caption'}>{day.caption}</span>}
          {day.mark && <span className={'day-mark ' + day.mark}>{day.mark === 'off' ? '休' : '班'}</span>}
        </>
        return day.inMonth && !preview
          ? <button key={day.key} className={className} data-date={day.key}
              aria-label={day.details} title={day.details} aria-current={current ? 'date' : undefined} aria-pressed={selected}
              onClick={(event) => { if (event.detail === 0) select(day.key) }}>
              {contents}
            </button>
          : <div key={day.key} className={className} aria-hidden="true">{contents}</div>
      })}
      </div>)}
    </div>
  </div>
}

function App({ initialSkin, initialDisplay }: { initialSkin: SkinId; initialDisplay: DisplayOptions }) {
  const [today, setToday] = useState(() => dayKey(new Date()))
  const [month, setMonth] = useState(() => monthOf(new Date()))
  const [selection, setSelection] = useState(today)
  const [selectionVersion, setSelectionVersion] = useState(0)
  const [skin, setSkin] = useState(initialSkin)
  const [saving, setSaving] = useState(false)
  const [appearanceError, setAppearanceError] = useState('')
  const [displayError, setDisplayError] = useState('')
  const [menu, setMenu] = useState<'display' | 'appearance' | null>(null)
  const [display, setDisplay] = useState(initialDisplay)
  const [scheduleOverrides, setScheduleOverrides] = useState<Partial<Record<number, AnnualMarks>>>({})
  const [savingLayer, setSavingLayer] = useState<Partial<Record<keyof DisplayOptions, boolean>>>({})
  const [refreshing, setRefreshing] = useState(false)
  const [scheduleMessage, setScheduleMessage] = useState('')
  const [turn, setTurn] = useState<Turn | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const busy = useRef(false)
  const animation = useRef(0)
  const displayArea = useRef<HTMLDivElement>(null)
  const appearanceArea = useRef<HTMLDivElement>(null)
  const displayButton = useRef<HTMLButtonElement>(null)
  const appearanceButton = useRef<HTMLButtonElement>(null)
  const clipId = useId()
  const reduced = useRef(window.matchMedia('(prefers-reduced-motion: reduce)'))

  useEffect(() => {
    function refresh() { setToday(dayKey(new Date())) }
    const timer = window.setInterval(refresh, 1000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(timer)
      cancelAnimationFrame(animation.current)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  useEffect(() => {
    if (!menu) return
    const area = menu === 'display' ? displayArea : appearanceArea
    function dismiss(event: PointerEvent) {
      if (!area.current?.contains(event.target as Node)) setMenu(null)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [menu])

  useEffect(() => {
    if (!windowHandle) return
    let active = true
    for (const year of [month.year - 1, month.year, month.year + 1]) {
      if (!annualNotices[year]) continue
      void invoke('read_holiday_cache', { year }).then((value) => {
        const marks = cachedMarks(value, year)
        if (active && marks) setScheduleOverrides((previous) => previous[year] ? previous : { ...previous, [year]: marks })
      }).catch(() => undefined)
    }
    return () => { active = false }
  }, [month.year])

  function select(date: string) {
    if (busy.current || gesture.current) return
    setSelection(date)
    setSelectionVersion((version) => version + 1)
  }

  function settle(direction: Direction, from: number, commit: boolean, grip = centralGrip, fromButton = false) {
    busy.current = true
    const end = commit ? 1 : 0
    const finish = () => {
      if (commit) setMonth((previous) => addMonth(previous, direction))
      setTurn(null)
      busy.current = false
    }
    if (reduced.current.matches || Math.abs(end - from) < 0.001) {
      finish()
      return
    }
    setTurn({ ...grip, direction, progress: from, phase: 'settle' })
    const start = performance.now()
    const duration = fromButton ? 620 : 135 + Math.abs(end - from) * 175
    const frame = (now: number) => {
      const time = (now - start) / duration
      if (time >= 1 || reduced.current.matches) {
        finish()
        return
      }
      const elapsed = Math.max(0, time)
      const eased = fromButton ? elapsed * elapsed * (3 - 2 * elapsed) : 1 - (1 - elapsed) ** 3
      setTurn({
        ...grip, direction, progress: from + (end - from) * eased, phase: 'settle',
        pointerY: grip.gripY + (grip.pointerY - grip.gripY) * (1 - eased),
      })
      animation.current = requestAnimationFrame(frame)
    }
    animation.current = requestAnimationFrame(frame)
  }

  function navigate(direction: Direction) {
    if (!busy.current && !gesture.current) settle(direction, 0, true, centralGrip, true)
  }

  function goToday() {
    if (busy.current || gesture.current) return
    const now = new Date()
    setToday(dayKey(now))
    setMonth(monthOf(now))
    select(dayKey(now))
    setMenu(null)
  }

  function press(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || event.pointerType !== 'mouse' || busy.current || gesture.current || menu) return
    const target = event.currentTarget
    gesture.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY, mode: 'pending', target,
      date: (event.target as HTMLElement).closest<HTMLElement>('[data-date]')?.dataset.date,
    }
    if (!gesture.current.date) target.focus({ preventScroll: true })
    target.setPointerCapture(event.pointerId)
  }

  function move(event: ReactPointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (!active || active.id !== event.pointerId) return
    const dx = event.clientX - active.x
    if (active.mode === 'pending') active.mode = dragMode(dx, event.clientY - active.y)
    if (active.mode === 'horizontal') {
      const bounds = active.target.getBoundingClientRect()
      active.preview = {
        direction: dx < 0 ? 1 : -1,
        progress: dragProgress(dx, active.target.clientWidth),
        gripX: active.x - bounds.left,
        gripY: active.y - bounds.top,
        pointerY: event.clientY - bounds.top,
        phase: 'drag',
      }
      setTurn(active.preview)
    }
  }

  function end(event: ReactPointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (!active || active.id !== event.pointerId) return
    gesture.current = null
    const dx = event.clientX - active.x
    const mode = active.mode === 'pending' ? dragMode(dx, event.clientY - active.y) : active.mode
    if (mode === 'horizontal') {
      const progress = dragProgress(dx, active.target.clientWidth)
      settle(dx < 0 ? 1 : -1, progress, progress >= commitAt, active.preview ?? centralGrip)
    } else if (mode === 'pending' && active.date) {
      const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-date]')
      if (hit?.dataset.date === active.date) select(active.date)
    }
  }

  function cancel() {
    const active = gesture.current
    if (!active) return
    gesture.current = null
    if (active.target.hasPointerCapture(active.id)) active.target.releasePointerCapture(active.id)
    if (active.preview) settle(active.preview.direction, active.preview.progress, false, active.preview)
  }

  async function chooseSkin(next: SkinId) {
    if (saving) return
    setSaving(true)
    setAppearanceError('')
    try {
      if (windowHandle) await invoke('save_skin', { skin: next })
      else localStorage.setItem('skin', next)
      setSkin(next)
      setMenu((previous) => previous === 'appearance' ? null : previous)
      appearanceButton.current?.focus()
    } catch {
      setAppearanceError('无法保存外观，请重试。')
    } finally {
      setSaving(false)
    }
  }

  async function toggleLayer(layer: keyof DisplayOptions, enabled: boolean) {
    setSavingLayer((previous) => ({ ...previous, [layer]: true }))
    setDisplayError('')
    try {
      if (windowHandle) await invoke('set_calendar_display', { layer, enabled })
      else {
        const saved = JSON.parse(localStorage.getItem('calendar-display') ?? '{}')
        localStorage.setItem('calendar-display', JSON.stringify({ ...saved, [layer]: enabled }))
      }
      setDisplay((previous) => ({ ...previous, [layer]: enabled }))
    } catch {
      setDisplayError('显示设置保存失败，请重试。')
    } finally {
      setSavingLayer((previous) => ({ ...previous, [layer]: false }))
    }
  }

  async function refreshSchedule(year: number) {
    if (!annualNotices[year] || !windowHandle || refreshing) return
    setRefreshing(true)
    setScheduleMessage('')
    try {
      const html = await invoke<string>('fetch_holiday_notice', { year })
      const document = new DOMParser().parseFromString(html, 'text/html')
      const paragraphs = [...document.querySelectorAll('p')].map((paragraph) => paragraph.textContent ?? '')
      const marks = parseAnnualNotice(year, document.body.textContent ?? '', paragraphs)
      await invoke('save_holiday_cache', { year, marks })
      setScheduleOverrides((previous) => ({ ...previous, [year]: marks }))
      setScheduleMessage(year + ' 年班休已更新')
    } catch {
      setScheduleMessage('更新失败，继续使用已收录的班休')
    } finally {
      setRefreshing(false)
    }
  }

  const theme = skins[skin]
  const colors = Object.fromEntries(Object.entries(theme.colors).map(([key, value]) => ['--' + key, value])) as CSSProperties
  const motion = !reduced.current.matches ? turn : null
  const shape = turn && revealShape(turn.direction, turn.progress, motion ? theme.motion.wave : 0)
  const previewDirection = turn?.direction
  const marks = useMemo(() => scheduleOverrides[month.year] ?? bundledMarks(month.year), [month.year, scheduleOverrides])
  const cells = useMemo(() => monthCells(month, display, marks), [month, display, marks])
  const mood = moodForSelection(cells, selection, marks)
  const preview = useMemo(() => {
    if (!previewDirection) return null
    const adjacent = addMonth(month, previewDirection)
    const adjacentMarks = scheduleOverrides[adjacent.year] ?? bundledMarks(adjacent.year)
    const adjacentCells = monthCells(adjacent, display, adjacentMarks)
    return { month: adjacent, cells: adjacentCells, mood: moodForSelection(adjacentCells, selection, adjacentMarks) }
  }, [month, previewDirection, display, scheduleOverrides, selection])
  const pages = useMemo(() => {
    if (!preview || !previewDirection) return null
    return {
      first: previewDirection === 1 ? month : preview.month,
      second: previewDirection === 1 ? preview.month : month,
      firstCells: previewDirection === 1 ? cells : preview.cells,
      secondCells: previewDirection === 1 ? preview.cells : cells,
      firstMood: previewDirection === 1 ? mood : preview.mood,
      secondMood: previewDirection === 1 ? preview.mood : mood,
      today, selection, skin,
    }
  }, [month, cells, preview, previewDirection, mood, today, selection, skin])

  return <main className="calendar" style={colors} data-skin={skin}
    onKeyDown={(event) => {
      if (event.key === 'Escape') {
        if (gesture.current) cancel()
        else if (menu) {
          setMenu(null)
          const button = menu === 'display' ? displayButton : appearanceButton
          button.current?.focus()
        }
      }
    }}>
    <header className="toolbar">
      <div className="display-control" ref={displayArea}>
        <button ref={displayButton} className="tool" title="日期设置" aria-label="日期设置"
          aria-expanded={menu === 'display'} aria-controls={menu === 'display' ? 'display-panel' : undefined}
          onClick={() => { setDisplayError(''); setMenu((previous) => previous === 'display' ? null : 'display') }}>
          <Glyph name="menu"/>
        </button>
        {menu === 'display' && <div className="toolbar-panel display-panel" id="display-panel" role="group" aria-label="日期和应用设置">
          <fieldset className="calendar-layers">
            <legend>日期显示</legend>
            {([['lunar', '农历'], ['festivals', '节日'], ['workdays', '周末和中国大陆班休']] as const).map(([layer, label]) =>
              <label key={layer} className="calendar-layer">
                {label}
                <input type="checkbox" checked={display[layer]} disabled={savingLayer[layer]}
                  onChange={(event) => void toggleLayer(layer, event.currentTarget.checked)}/>
              </label>
            )}
            {display.workdays && windowHandle && <button className="refresh-schedule" disabled={refreshing || !annualNotices[month.year]}
              onClick={() => void refreshSchedule(month.year)}>
              {refreshing ? '正在更新班休…' : annualNotices[month.year] ? '更新 ' + month.year + ' 年班休' : '未收录 ' + month.year + ' 年班休'}
            </button>}
            {scheduleMessage && <span className="schedule-message" aria-live="polite">{scheduleMessage}</span>}
            {displayError && <p role="alert">{displayError}</p>}
          </fieldset>
          <button className="quit" onClick={() => { if (windowHandle) void windowHandle.close() }}>退出应用</button>
        </div>}
      </div>
      <WindowDrag/>
      <div className="controls">
        <button className="tool" title="上一月" aria-label="上一月" onClick={() => navigate(-1)}><Glyph name="back"/></button>
        <button className="tool" title="下一月" aria-label="下一月" onClick={() => navigate(1)}><Glyph name="next"/></button>
        <button className="tool today-tool" title="回到今天" aria-label="回到今天" onClick={goToday}>今天</button>
        <div className="appearance" ref={appearanceArea}>
          <button ref={appearanceButton} className="tool" title="切换皮肤" aria-label="切换皮肤" aria-expanded={menu === 'appearance'}
            aria-controls={menu === 'appearance' ? 'appearance-panel' : undefined}
            onClick={() => { setAppearanceError(''); setMenu((previous) => previous === 'appearance' ? null : 'appearance') }}>
            <Glyph name="look"/>
          </button>
          {menu === 'appearance' && <div className="toolbar-panel appearance-panel" id="appearance-panel" role="group" aria-label="切换皮肤">
            {(Object.keys(skins) as SkinId[]).map((id) => <button key={id} disabled={saving || id === skin}
              onClick={() => void chooseSkin(id)}>
              <span className="swatch" style={{ background: skins[id].colors.hero, borderColor: skins[id].colors.accent }}/>
              {skins[id].name}
              {id === skin && <span className="check" aria-label="使用中">✓</span>}
            </button>)}
            {appearanceError && <p role="alert">{appearanceError}</p>}
          </div>}
        </div>
      </div>
    </header>
    <span className="sr-only" role="status">{month.year} 年 {month.month} 月</span>
    <div className="page" tabIndex={-1} data-phase={turn?.phase ?? 'idle'}
      onPointerDown={press} onPointerMove={move} onPointerUp={end}
      onPointerCancel={cancel} onLostPointerCapture={cancel} onContextMenu={(event) => event.preventDefault()}>
      <Sheet month={month} cells={cells} mood={mood} selectionVersion={selectionVersion} today={today} selection={selection} skin={skin} select={select} motion={motion}/>
      {turn && preview && shape && turn.progress > 0 && <>
        <svg className="turn-svg" viewBox="0 0 360 315" preserveAspectRatio="none" aria-hidden="true">
          <defs><clipPath id={clipId}><path d={shape.fill}/></clipPath></defs>
        </svg>
        <div className="revealed" aria-hidden="true" style={{ clipPath: 'url(#' + clipId + ')' }}>
          <Sheet month={preview.month} cells={preview.cells} mood={preview.mood} selectionVersion={selectionVersion} today={today} selection={selection} skin={skin} select={select} motion={motion} preview/>
        </div>
        {!reduced.current.matches && <svg className="turn-svg sheen" viewBox="0 0 360 315" preserveAspectRatio="none"
          style={{ opacity: theme.motion.highlight * Math.min(1, turn.progress * 30, (1 - turn.progress) * 30) }}
          aria-hidden="true">
          <path className="water-shadow" d={shape.curve}/>
          <path className="water-light" d={shape.curve}/>
          <path className="water-thread" d={shape.curve}/>
        </svg>}
      </>}
      <ClothSurface motion={motion} pages={pages}/>
    </div>
  </main>
}

async function boot() {
  const [value, preferences] = await Promise.all([
    windowHandle ? invoke('read_skin').catch(() => null) : localStorage.getItem('skin'),
    windowHandle ? invoke('read_calendar_display').catch(() => null) : (() => {
      try { return JSON.parse(localStorage.getItem('calendar-display') ?? 'null') } catch { return null }
    })(),
  ])
  createRoot(document.getElementById('root')!).render(<App initialSkin={isSkin(value) ? value : defaultSkin}
    initialDisplay={displayOptions(preferences)}/>)
  if (windowHandle) requestAnimationFrame(() => requestAnimationFrame(() => void windowHandle.show()))
}

void boot()
