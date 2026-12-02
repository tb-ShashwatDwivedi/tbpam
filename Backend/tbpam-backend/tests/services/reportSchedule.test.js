import { describe, expect, it, afterEach } from '@jest/globals';
import { computeNextRun } from '../../src/services/service.js';

const ORIGINAL_TZ = process.env.TZ;
const SCHEDULE_TZ = 'Asia/Kolkata';

/** Wall clock of an instant in the schedule timezone. */
const wallClockInScheduleTz = (date) =>
    new Intl.DateTimeFormat('en-GB', {
        timeZone: SCHEDULE_TZ,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
    })
        .format(date)
        .replace(',', '');

const setProcessTz = (tz) => {
    process.env.TZ = tz;
};

afterEach(() => {
    if (ORIGINAL_TZ === undefined) delete process.env.TZ;
    else process.env.TZ = ORIGINAL_TZ;
});

describe('computeNextRun — report schedule times', () => {
    it('runs a daily schedule at the configured wall-clock time', () => {
        setProcessTz(SCHEDULE_TZ);
        const next = computeNextRun('Daily', '12:02');

        const clock = wallClockInScheduleTz(next);
        expect(clock.slice(11)).toBe('12:02:00');
    });

    it('produces the same instant whatever timezone the backend runs in', () => {
        setProcessTz(SCHEDULE_TZ);
        const fromIst = computeNextRun('Daily', '12:02').getTime();

        setProcessTz('UTC');
        const fromUtc = computeNextRun('Daily', '12:02').getTime();

        setProcessTz('America/New_York');
        const fromNewYork = computeNextRun('Daily', '12:02').getTime();

        expect(fromUtc).toBe(fromIst);
        expect(fromNewYork).toBe(fromIst);
    });

    it('schedules 12:02 in the access calendar, not in UTC', () => {
        setProcessTz('UTC');
        const next = computeNextRun('Daily', '12:02');

        // 12:02 in +05:30 is 06:32 UTC.
        expect(next.getUTCHours()).toBe(6);
        expect(next.getUTCMinutes()).toBe(32);
        expect(wallClockInScheduleTz(next).slice(11)).toBe('12:02:00');
    });

    it('moves a daily schedule to tomorrow once the time has passed', () => {
        setProcessTz(SCHEDULE_TZ);
        const now = new Date();
        const past = wallClockInScheduleTz(now).slice(0, 10).split('/');
        const todayKey = `${past[2]}-${past[1]}-${past[0]}`;
        const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const yesterdayClock = wallClockInScheduleTz(yesterday);

        // A run time that already passed today must land tomorrow.
        const next = computeNextRun('Daily', yesterdayClock.slice(11, 16));
        const nextClock = wallClockInScheduleTz(next);

        expect(nextClock.slice(11, 16)).toBe(yesterdayClock.slice(11, 16));
        expect(next.getTime()).toBeGreaterThan(now.getTime());
        expect(nextClock.slice(0, 10)).not.toBe(todayKey);
    });

    it('keeps the weekly schedule on the chosen weekday', () => {
        setProcessTz(SCHEDULE_TZ);
        const next = computeNextRun('Weekly', '12:02', 'Friday');

        const weekday = new Intl.DateTimeFormat('en-US', {
            timeZone: SCHEDULE_TZ,
            weekday: 'long',
        }).format(next);

        expect(weekday).toBe('Friday');
        expect(wallClockInScheduleTz(next).slice(11)).toBe('12:02:00');
    });

    it('keeps the monthly schedule on the chosen day of month', () => {
        setProcessTz(SCHEDULE_TZ);
        const next = computeNextRun('Monthly', '12:02', undefined, '15');

        const day = new Intl.DateTimeFormat('en-GB', {
            timeZone: SCHEDULE_TZ,
            day: '2-digit',
        }).format(next);

        expect(day).toBe('15');
        expect(wallClockInScheduleTz(next).slice(11)).toBe('12:02:00');
    });
});
