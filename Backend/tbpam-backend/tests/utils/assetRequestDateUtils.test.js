import { describe, expect, it } from '@jest/globals';
import {
    ACCESS_CALENDAR_TZ,
    getTodayCalendarDateKey,
    normalizeAccessDateRange,
    sqlAccessToday,
    toCalendarDateKey,
    toCalendarDateString,
} from '../../src/helpers/assetRequestDateUtils.js';

describe('assetRequestDateUtils — calendar-day resolution', () => {
    it('keeps a plain calendar date exactly as requested', () => {
        expect(toCalendarDateKey('2026-12-04')).toBe('2026-12-04');
        expect(toCalendarDateKey('2026-12-01')).toBe('2026-12-01');
    });

    it('keeps the legacy UTC day-boundary encodings on the selected day', () => {
        // The old UI sent the start as UTC midnight and the end as UTC end-of-day.
        // Reading those in a +05:30 calendar moved the end date to the next day.
        expect(toCalendarDateKey('2026-12-01T00:00:00.000Z')).toBe('2026-12-01');
        expect(toCalendarDateKey('2026-12-04T23:59:59.999Z')).toBe('2026-12-04');
    });

    it('resolves a timestamp by the zone it declares', () => {
        expect(toCalendarDateKey('2026-12-04T23:59:59.999+05:30')).toBe('2026-12-04');
        expect(toCalendarDateKey('2026-12-04T23:59:59.999-05:00')).toBe('2026-12-04');
        expect(toCalendarDateKey('2026-12-04T00:30:00+05:30')).toBe('2026-12-04');
    });

    it('resolves a timestamp without an offset on its own calendar day', () => {
        expect(ACCESS_CALENDAR_TZ).toBe('Asia/Kolkata');
        expect(toCalendarDateKey('2026-12-04T02:00:00')).toBe('2026-12-04');
        expect(toCalendarDateKey('2026-12-04T20:00:00')).toBe('2026-12-04');
    });

    it('reads a Postgres DATE object as its local calendar day', () => {
        // pg materialises DATE columns at local midnight.
        expect(toCalendarDateKey(new Date(2026, 11, 4))).toBe('2026-12-04');
        expect(toCalendarDateKey(new Date(2026, 0, 1))).toBe('2026-01-01');
    });

    it('returns null for unusable input', () => {
        expect(toCalendarDateKey('')).toBeNull();
        expect(toCalendarDateKey(null)).toBeNull();
        expect(toCalendarDateKey('not-a-date')).toBeNull();
        expect(toCalendarDateKey(new Date('nope'))).toBeNull();
    });

    it('serialises stored dates as plain calendar days', () => {
        expect(toCalendarDateString('2026-12-04')).toBe('2026-12-04');
        expect(toCalendarDateString(new Date(2026, 11, 4))).toBe('2026-12-04');
    });
});

describe('assetRequestDateUtils — normalizeAccessDateRange', () => {
    // The window must stay in the future for the "cannot be before today" guard.
    const futureDay = (daysFromToday) => {
        const d = new Date();
        d.setDate(d.getDate() + daysFromToday);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    it('keeps a 1 Dec → 4 Dec request on 1 Dec → 4 Dec', () => {
        const start = futureDay(10);
        const end = futureDay(13);
        const normalized = normalizeAccessDateRange(start, end);

        expect(normalized.error).toBeUndefined();
        expect(normalized.start).toBe(start);
        expect(normalized.end).toBe(end);
    });

    it('keeps a legacy ISO 1 Dec → 4 Dec request on 1 Dec → 4 Dec', () => {
        const start = futureDay(10);
        const end = futureDay(13);
        const normalized = normalizeAccessDateRange(
            `${start}T00:00:00.000Z`,
            `${end}T23:59:59.999Z`,
        );

        expect(normalized.error).toBeUndefined();
        expect(normalized.start).toBe(start);
        expect(normalized.end).toBe(end);
    });

    it('treats the end day as inclusive (same day = one day of access)', () => {
        const normalized = normalizeAccessDateRange('2026-12-04', '2026-12-04');

        expect(normalized.start).toBe('2026-12-04');
        expect(normalized.end).toBe('2026-12-04');
    });

    it('rejects an end date before the start date', () => {
        const normalized = normalizeAccessDateRange('2026-12-04', '2026-12-01');
        expect(normalized.error).toBe('end_date cannot be before start_date');
    });

    it('rejects a start date before today', () => {
        const normalized = normalizeAccessDateRange('2000-01-01', '2000-01-02');
        expect(normalized.error).toBe('start_date cannot be before today');
    });
});

describe('assetRequestDateUtils — today', () => {
    it('reports today in the access calendar timezone', () => {
        const todayKey = getTodayCalendarDateKey();
        const expected = new Intl.DateTimeFormat('en-CA', {
            timeZone: ACCESS_CALENDAR_TZ,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(new Date());

        expect(todayKey).toBe(expected);
    });

    it('builds the SQL fragment against the access calendar timezone', () => {
        expect(sqlAccessToday).toContain(ACCESS_CALENDAR_TZ);
        expect(sqlAccessToday).toContain('::date');
    });
});
