import { Solar } from 'lunar-typescript'
import { monthDays } from './calendar.ts'
import type { Day, Month } from './calendar.ts'
import data from './annual-holidays.json' with { type: 'json' }

export type DisplayOptions = { lunar: boolean; festivals: boolean; workdays: boolean }
export type WorkMark = 'off' | 'work'
export type AnnualMarks = Record<string, WorkMark>
export type DateCell = Day & { caption?: string; festival?: boolean; mark?: WorkMark; details: string }
type Notice = { source: string; document: string; off: string[][]; work: string[] }

export const defaultDisplayOptions: DisplayOptions = { lunar: true, festivals: true, workdays: true }
export const annualNotices: Partial<Record<number, Notice>> = data
const dayMs = 86_400_000

export function displayOptions(value: unknown): DisplayOptions {
  if (!value || typeof value !== 'object') return { ...defaultDisplayOptions }
  const source = value as Partial<Record<keyof DisplayOptions, unknown>>
  return {
    lunar: typeof source.lunar === 'boolean' ? source.lunar : true,
    festivals: typeof source.festivals === 'boolean' ? source.festivals : true,
    workdays: typeof source.workdays === 'boolean' ? source.workdays : true,
  }
}

function dateKey(date: Date) {
  return date.toISOString().substring(0, 10)
}

function makeDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day)
    throw new Error('Invalid notice date')
  return date
}

function addOffDays(marks: AnnualMarks, year: number, start: Date, end: Date) {
  for (let time = +start; time <= +end; time += dayMs) {
    const date = new Date(time)
    if (date.getUTCFullYear() === year) marks[dateKey(date)] = 'off'
  }
}

export function bundledMarks(year: number): AnnualMarks | undefined {
  const notice = annualNotices[year]
  if (!notice) return
  const marks: AnnualMarks = {}
  for (const [start, end] of notice.off) {
    addOffDays(marks, year, new Date(year + '-' + start + 'T00:00:00Z'), new Date(year + '-' + end + 'T00:00:00Z'))
  }
  for (const day of notice.work) marks[year + '-' + day] = 'work'
  return marks
}

function usableMarks(marks: AnnualMarks, year: number) {
  const entries = Object.entries(marks)
  const datesValid = entries.every(([key, value]) => {
    if (!key.startsWith(year + '-') || (value !== 'off' && value !== 'work')) return false
    const date = new Date(key + 'T00:00:00Z')
    return Number.isFinite(+date) && dateKey(date) === key
  })
  const offCount = entries.filter(([, value]) => value === 'off').length
  return datesValid && offCount >= 20 && offCount <= 50
}

export function cachedMarks(value: unknown, year: number): AnnualMarks | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value) && usableMarks(value as AnnualMarks, year))
    return value as AnnualMarks
}

export function parseAnnualNotice(year: number, documentText: string, paragraphs: string[]): AnnualMarks {
  const notice = annualNotices[year]
  const identity = documentText.replace(/\s/g, '')
  const title = '国务院办公厅关于' + year + '年部分节假日安排的通知'
  if (!notice || (!identity.includes(notice.document) && !identity.includes(title)))
    throw new Error('Unexpected annual notice')
  const marks: AnnualMarks = {}
  const names = new Set<string>()
  const groups = new Set(paragraphs.map((text) => text.trim()).filter((line) => /^[一二三四五六七八]、/.test(line)))
  for (const line of groups) {
    const row = line.replace(/（[^）]*）|\([^)]*\)|\s/g, '')
    const heading = /^[一二三四五六七八]、([^：:]+)[：:]/.exec(row)
    if (!heading || names.has(heading[1])) continue
    names.add(heading[1])
    const [holidayText, ...sentences] = row.slice(heading[0].length).split('。')
    const range = /^(\d{1,2})月(\d{1,2})日(?:(?:至|—|-)(?:(\d{1,2})月)?(\d{1,2})日)?放假/.exec(holidayText)
    if (!range) throw new Error('Unrecognized holiday range')
    let start = makeDate(year, Number(range[1]), Number(range[2]))
    let end = makeDate(year, Number(range[3] ?? range[1]), Number(range[4] ?? range[2]))
    if (holidayText.includes('与周末连休') && !range[4]) {
      if (start.getUTCDay() === 1) start = new Date(+start - 2 * dayMs)
      else if (end.getUTCDay() === 5) end = new Date(+end + 2 * dayMs)
      else throw new Error('Unrecognized adjoining weekend')
    }
    const length = (+end - +start) / dayMs + 1
    const statedLength = /共(\d+)天/.exec(holidayText)
    if (length < 1 || length > 16 || (statedLength && length !== Number(statedLength[1])))
      throw new Error('Inconsistent leave length')
    addOffDays(marks, year, start, end)
    for (const sentence of sentences.filter((text) => text.endsWith('上班'))) {
      const workDates = Array.from(sentence.matchAll(/(\d{1,2})月(\d{1,2})日/g))
      if (!workDates.length) throw new Error('Unrecognized makeup work date')
      for (const [, month, day] of workDates) marks[dateKey(makeDate(year, Number(month), Number(day)))] = 'work'
    }
  }
  const labels = [...names].join('、')
  if (!['元旦', '春节', '清明节', '劳动节', '端午节', '中秋节', '国庆节'].every((name) => labels.includes(name))
    || !usableMarks(marks, year)) throw new Error('Incomplete annual notice')
  return marks
}

const fixedFestivals: Record<string, string> = {
  '01-01': '元旦', '03-08': '妇女节', '05-01': '劳动节', '06-01': '儿童节',
  '09-10': '教师节', '10-01': '国庆节',
}
const lunarFestivals: Record<string, string> = {
  '1-1': '春节', '1-15': '元宵节', '2-2': '龙抬头', '5-5': '端午节', '7-7': '七夕',
  '7-15': '中元节', '8-15': '中秋节', '9-9': '重阳节', '12-8': '腊八节',
}

export function effectiveWorkMark(day: Pick<Day, 'key' | 'weekday'>, marks: AnnualMarks | undefined): WorkMark | undefined {
  return marks?.[day.key] ?? ((day.weekday === 0 || day.weekday === 6) ? 'off' : undefined)
}

export function monthCells(month: Month, display: DisplayOptions, marks: AnnualMarks | undefined): DateCell[] {
  return monthDays(month).map((day) => {
    if (!day.inMonth) return { ...day, details: day.key }
    let lunarDay: string | undefined
    let lunarDate = ''
    const festivals: string[] = []
    if (display.festivals) {
      const fixed = fixedFestivals[day.key.slice(-5)]
      if (fixed) festivals.push(fixed)
    }
    if (display.lunar || display.festivals) {
      const [year, monthNumber, dayNumber] = day.key.split('-').map(Number)
      try {
        const solar = Solar.fromYmd(year, monthNumber, dayNumber)
        const lunar = solar.getLunar()
        if (display.lunar) {
          const lunarMonth = lunar.getMonthInChinese() + '月'
          lunarDay = lunar.getDay() === 1 ? lunarMonth : lunar.getDayInChinese()
          lunarDate = '农历' + lunarMonth + lunar.getDayInChinese()
        }
        if (display.festivals) {
          const festival = lunarFestivals[lunar.getMonth() + '-' + lunar.getDay()]
          if (festival) festivals.push(festival)
          if (lunar.getJieQi() === '清明') festivals.push('清明节')
          const next = solar.next(1).getLunar()
          if (next.getMonth() === 1 && next.getDay() === 1) festivals.push('除夕')
        }
      } catch {
        // Keep the Gregorian date visible if a date is outside the lunar library's range.
      }
    }
    const announced = display.workdays ? marks?.[day.key] : undefined
    const mark = display.workdays ? effectiveWorkMark(day, marks) : undefined
    const status = announced === 'work' ? '调休上班' : announced === 'off' ? '放假' : mark === 'off' ? '周末休息' : ''
    const details = [day.key, lunarDate, ...festivals, status].filter(Boolean).join('，')
    return { ...day, caption: festivals[0] || lunarDay, festival: festivals.length > 0, mark, details }
  })
}
