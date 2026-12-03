import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { computeSlots, zonedTimeToUtc, localDate } from '../lib/booking/slots.ts'

const TZ = 'America/Chicago'
const weekdays = [1, 2, 3, 4, 5].map((weekday) => ({
  weekday,
  start_time: '09:00',
  end_time: '17:00',
  effective_from: null,
  effective_until: null,
}))

const settings = {
  business_timezone: TZ,
  slot_interval_minutes: 30,
  min_notice_hours: 24,
  booking_window_days: 14,
}

const strategyCall = {
  id: 'st-1',
  duration_minutes: 30,
  buffer_before_minutes: null,
  buffer_after_minutes: null,
  min_notice_hours: null,
  max_advance_days: null,
  max_per_day: null,
}

// Monday 7 December 2026, 00:00 Central (UTC-6).
const MONDAY_MIDNIGHT = Date.parse('2026-12-07T06:00:00Z')

function slotsFor(overrides = {}) {
  return computeSlots({
    calendar: { rules: weekdays, exceptions: [], busy: [], ...overrides.calendar },
    sessionType: { ...strategyCall, ...overrides.sessionType },
    settings: { ...settings, ...overrides.settings },
    now: overrides.now ?? MONDAY_MIDNIGHT,
  })
}

function day(days, date) {
  return days.find((d) => d.date === date)
}

describe('time zone helpers', () => {
  it('converts Central wall time to UTC in winter and summer', () => {
    assert.equal(new Date(zonedTimeToUtc('2026-12-08', 9 * 60, TZ)).toISOString(), '2026-12-08T15:00:00.000Z')
    assert.equal(new Date(zonedTimeToUtc('2027-06-08', 9 * 60, TZ)).toISOString(), '2027-06-08T14:00:00.000Z')
  })

  it('returns null for a time skipped by daylight saving', () => {
    assert.equal(zonedTimeToUtc('2027-03-14', 2 * 60 + 30, TZ), null)
  })

  it('reports the local date of an instant', () => {
    assert.equal(localDate(Date.parse('2026-12-08T05:30:00Z'), TZ), '2026-12-07')
  })
})

describe('computeSlots', () => {
  it('respects minimum notice and offers every half hour of a working day', () => {
    const days = slotsFor()
    assert.equal(day(days, '2026-12-07'), undefined)
    const tuesday = day(days, '2026-12-08')
    assert.equal(tuesday.slots.length, 16)
    assert.equal(tuesday.slots[0], '2026-12-08T15:00:00.000Z')
    assert.equal(tuesday.slots.at(-1), '2026-12-08T22:30:00.000Z')
  })

  it('cuts off part of a day that falls inside the notice period', () => {
    const days = slotsFor({ now: Date.parse('2026-12-07T18:00:00Z') })
    const tuesday = day(days, '2026-12-08')
    assert.equal(tuesday.slots[0], '2026-12-08T18:00:00.000Z')
  })

  it('offers nothing on weekends', () => {
    const days = slotsFor()
    assert.equal(day(days, '2026-12-12'), undefined)
    assert.equal(day(days, '2026-12-13'), undefined)
  })

  it('stops at the end of the booking window', () => {
    const days = slotsFor({ settings: { booking_window_days: 3 } })
    assert.deepEqual(
      days.map((d) => d.date),
      ['2026-12-08', '2026-12-09'],
    )
    assert.ok(day(days, '2026-12-09').slots.every((slot) => Date.parse(slot) <= MONDAY_MIDNIGHT + 3 * 86_400_000))
  })

  it('hides times taken by existing bookings', () => {
    const busy = [
      {
        starts_at: '2026-12-08T16:00:00Z',
        ends_at: '2026-12-08T16:30:00Z',
        session_type_id: 'st-1',
        local_date: '2026-12-08',
      },
    ]
    const tuesday = day(slotsFor({ calendar: { busy } }), '2026-12-08')
    assert.ok(!tuesday.slots.includes('2026-12-08T16:00:00.000Z'))
    assert.ok(tuesday.slots.includes('2026-12-08T16:30:00.000Z'))
    assert.ok(tuesday.slots.includes('2026-12-08T15:30:00.000Z'))
  })

  it('applies buffers around a new session', () => {
    const busy = [
      {
        starts_at: '2026-12-08T16:00:00Z',
        ends_at: '2026-12-08T16:30:00Z',
        session_type_id: 'other',
        local_date: '2026-12-08',
      },
    ]
    const tuesday = day(
      slotsFor({ calendar: { busy }, sessionType: { buffer_before_minutes: 15, buffer_after_minutes: 15 } }),
      '2026-12-08',
    )
    assert.ok(!tuesday.slots.includes('2026-12-08T15:30:00.000Z'))
    assert.ok(!tuesday.slots.includes('2026-12-08T16:30:00.000Z'))
    assert.ok(tuesday.slots.includes('2026-12-08T17:00:00.000Z'))
  })

  it('removes blocked time and adds extra hours', () => {
    const exceptions = [
      { kind: 'blocked', starts_at: '2026-12-09T06:00:00Z', ends_at: '2026-12-10T06:00:00Z' },
      { kind: 'extra_hours', starts_at: '2026-12-12T16:00:00Z', ends_at: '2026-12-12T18:00:00Z' },
    ]
    const days = slotsFor({ calendar: { exceptions } })
    assert.equal(day(days, '2026-12-09'), undefined)
    assert.deepEqual(day(days, '2026-12-12').slots, [
      '2026-12-12T16:00:00.000Z',
      '2026-12-12T16:30:00.000Z',
      '2026-12-12T17:00:00.000Z',
      '2026-12-12T17:30:00.000Z',
    ])
  })

  it('closes a day once it reaches the daily limit', () => {
    const busy = [
      {
        starts_at: '2026-12-08T15:00:00Z',
        ends_at: '2026-12-08T15:30:00Z',
        session_type_id: 'st-1',
        local_date: '2026-12-08',
      },
    ]
    const days = slotsFor({ calendar: { busy }, sessionType: { max_per_day: 1 } })
    assert.equal(day(days, '2026-12-08'), undefined)
    assert.ok(day(days, '2026-12-09'))
  })

  it('keeps local hours across a daylight saving change', () => {
    const now = Date.parse('2027-03-11T06:00:00Z')
    const days = slotsFor({ now })
    assert.equal(day(days, '2027-03-12').slots[0], '2027-03-12T15:00:00.000Z')
    assert.equal(day(days, '2027-03-15').slots[0], '2027-03-15T14:00:00.000Z')
  })

  it('does not let a session run past the end of a rule', () => {
    const tuesday = day(slotsFor({ sessionType: { duration_minutes: 60 } }), '2026-12-08')
    assert.equal(tuesday.slots.at(-1), '2026-12-08T22:00:00.000Z')
  })
})
