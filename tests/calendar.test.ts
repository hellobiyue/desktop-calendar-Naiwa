import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addMonth, dayKey, monthDays } from '../src/calendar.ts'
import { commitAt, dragMode, dragProgress, revealShape, sheetOffset, silkOffset } from '../src/turn.ts'

test('Gregorian leap years, Monday-first placement, and stable six-week grid', () => {
  for (const [year, count] of [[1900, 28], [2000, 29], [2024, 29], [2025, 28]]) {
    const days = monthDays({ year, month: 2 })
    assert.equal(days.length, 42)
    assert.equal(days.filter((date) => date.inMonth).length, count)
    assert.equal(new Set(days.map((date) => date.key)).size, 42)
  }
  const february = monthDays({ year: 2024, month: 2 })
  assert.equal(february[0].key, '2024-01-29')
  assert.equal(february[3].key, '2024-02-01')
  assert.equal(february[41].key, '2024-03-10')
  assert.equal(dayKey(new Date(2026, 11, 3, 0, 0, 1)), '2026-12-03')
})

test('December–January navigation works in both directions', () => {
  const december = { year: 2026, month: 12 }
  const january = { year: 2027, month: 1 }
  assert.deepEqual(addMonth(december, 1), january)
  assert.deepEqual(addMonth(january, -1), december)
})

test('horizontal activation, reversible progress, and release threshold', () => {
  assert.equal(dragMode(7, 0), 'pending')
  assert.equal(dragMode(-8, 3), 'horizontal')
  assert.equal(dragMode(3, 8), 'vertical')
  assert.equal(dragProgress(-180, 360), 0.5)
  assert.equal(dragProgress(-54, 360), 0.15)
  assert.equal(dragProgress(108, 360), commitAt)
  assert.ok(dragProgress(107, 360) < commitAt)
  assert.equal(dragProgress(500, 360), 1)
  assert.match(revealShape(1, .25, 20).curve, /^M 270 0/)
  assert.match(revealShape(-1, .25, 20).curve, /^M 90 0/)
})

test('the whole sheets track the pointer and their wave relaxes at either end', () => {
  assert.equal(sheetOffset(1, .5, false), -180)
  assert.equal(sheetOffset(1, .5, true), 180)
  assert.equal(sheetOffset(-1, .5, false), 180)
  assert.equal(sheetOffset(-1, .5, true), -180)
  assert.notEqual(silkOffset(.2, 1, .5, 20), silkOffset(.8, 1, .5, 20))
  assert.ok(Math.abs(silkOffset(.5, 1, 0, 20)) < 1e-10)
  assert.ok(Math.abs(silkOffset(.5, 1, 1, 20)) < 1e-10)
})
