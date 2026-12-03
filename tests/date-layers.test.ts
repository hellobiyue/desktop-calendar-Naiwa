import assert from 'node:assert/strict'
import { test } from 'node:test'
import { annualNotices, bundledMarks, cachedMarks, defaultDisplayOptions, displayOptions, monthCells, parseAnnualNotice } from '../src/holidays.ts'

test('verified annual notices preserve official cross-month holidays and makeup days', () => {
  const totals = { 2024: [30, 8], 2025: [28, 5], 2026: [33, 6], 2027: [29, 5] }
  for (const [year, [daysOff, makeup]] of Object.entries(totals)) {
    const marks = Object.values(bundledMarks(Number(year))!)
    assert.equal(marks.filter((value) => value === 'off').length, daysOff)
    assert.equal(marks.filter((value) => value === 'work').length, makeup)
  }
  assert.equal(bundledMarks(2024)?.['2024-02-09'], undefined)
  assert.equal(bundledMarks(2025)?.['2025-06-01'], 'off')
  assert.equal(bundledMarks(2026)?.['2026-10-10'], 'work')
  assert.equal(bundledMarks(2027)?.['2027-01-31'], 'work')
  assert.equal(bundledMarks(2028), undefined)
})

test('date layers work independently and expose lunar text when a festival takes the caption', () => {
  const month = { year: 2027, month: 2 }
  const marks = bundledMarks(2027)
  const get = (display = defaultDisplayOptions) => monthCells(month, display, marks).find((day) => day.key === '2027-02-06')!
  assert.equal(get().caption, '春节')
  assert.match(get().details, /农历正月初一/)
  assert.equal(get().mark, 'off')
  assert.equal(get({ lunar: true, festivals: false, workdays: false }).caption, '正月')
  assert.equal(get({ lunar: false, festivals: true, workdays: false }).caption, '春节')
  assert.equal(get({ lunar: false, festivals: true, workdays: false }).details.includes('农历'), false)
  assert.equal(get({ lunar: false, festivals: false, workdays: true }).caption, undefined)
  assert.equal(get({ lunar: false, festivals: false, workdays: true }).mark, 'off')
  assert.deepEqual(displayOptions({ lunar: false }), { lunar: false, festivals: true, workdays: true })
})

test('lunar conversion covers leap months, Qingming and a 29-day lunar year end', () => {
  const july = monthCells({ year: 2025, month: 7 }, defaultDisplayOptions, bundledMarks(2025))
  assert.equal(july.find((day) => day.key === '2025-07-25')?.caption, '闰六月')
  const april = monthCells({ year: 2026, month: 4 }, defaultDisplayOptions, bundledMarks(2026))
  assert.equal(april.find((day) => day.key === '2026-04-05')?.caption, '清明节')
  const february = monthCells({ year: 2027, month: 2 }, defaultDisplayOptions, bundledMarks(2027))
  assert.equal(february.find((day) => day.key === '2027-02-05')?.caption, '除夕')
})

test('annual notice parser accepts complete notices and rejects invalid or partial replacement data', () => {
  const rows = [
    '一、元旦：1月1日至3日放假。',
    '二、春节：2月5日至13日放假。1月31日、2月14日上班。',
    '三、清明节：4月3日至5日放假。',
    '四、劳动节：5月1日至5日放假。5月8日上班。',
    '五、端午节：6月9日放假。',
    '六、中秋节：9月15日放假。',
    '七、国庆节：10月1日至7日放假。9月26日、10月9日上班。',
  ]
  const document = annualNotices[2027]!.document
  assert.deepEqual(parseAnnualNotice(2027, document, rows), bundledMarks(2027))
  assert.throws(() => parseAnnualNotice(2027, document, rows.slice(1)))
  assert.throws(() => parseAnnualNotice(2027, '往年公告', rows))
  assert.equal(cachedMarks({ '2027-02-30': 'off' }, 2027), undefined)
  assert.equal(cachedMarks(bundledMarks(2026), 2027), undefined)
})

test('ordinary weekends remain rest days and announced makeup work takes priority', () => {
  const october = { year: 2026, month: 10 }
  const known = bundledMarks(2026)
  const day = (key: string, options = defaultDisplayOptions) =>
    monthCells(october, options, known).find((cell) => cell.key === key)!
  assert.equal(day('2026-10-10').mark, 'work')
  assert.match(day('2026-10-10').details, /调休上班/)
  assert.equal(day('2026-10-11').mark, 'off')
  assert.match(day('2026-10-11').details, /周末休息/)
  assert.equal(day('2026-10-04').mark, 'off')
  assert.match(day('2026-10-04').details, /放假/)
  assert.equal(day('2026-10-12').mark, undefined)
  assert.equal(day('2026-10-11', { ...defaultDisplayOptions, workdays: false }).mark, undefined)

  const unknown = monthCells({ year: 2028, month: 1 }, defaultDisplayOptions, undefined)
  assert.equal(unknown.find((cell) => cell.key === '2028-01-08')?.mark, 'off')
  assert.equal(unknown.find((cell) => cell.key === '2028-01-03')?.mark, undefined)
})
