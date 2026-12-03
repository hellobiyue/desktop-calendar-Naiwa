export type Month = { year: number; month: number }
export type Day = { key: string; number: number; weekday: number; inMonth: boolean }
export type Direction = -1 | 1

function localDate(year: number, monthIndex: number, day: number) {
  const date = new Date(0)
  date.setHours(12, 0, 0, 0)
  date.setFullYear(year, monthIndex, day)
  return date
}

export function monthOf(date: Date): Month {
  return { year: date.getFullYear(), month: date.getMonth() + 1 }
}

export function dayKey(date: Date) {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return [year, month, day].join('-')
}

export function addMonth({ year, month }: Month, step: Direction): Month {
  return monthOf(localDate(year, month - 1 + step, 1))
}

export function monthDays({ year, month }: Month): Day[] {
  const first = localDate(year, month - 1, 1)
  const offset = (first.getDay() + 6) % 7
  return Array.from({ length: 42 }, (_, index) => {
    const date = localDate(year, month - 1, 1 - offset + index)
    return { key: dayKey(date), number: date.getDate(), weekday: date.getDay(), inMonth: date.getMonth() === month - 1 }
  })
}
