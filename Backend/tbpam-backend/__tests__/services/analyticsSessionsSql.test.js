import { describe, it, expect } from '@jest/globals';
import { script } from '../../src/constants/Scripts.js';

const whereCount = (sql) => (sql.match(/\bWHERE\b/gi) || []).length;

describe('ANALYTICS_LIST_SESSIONS composition', () => {
    it('base query has exactly one WHERE clause', () => {
        expect(whereCount(script.ANALYTICS_LIST_SESSIONS)).toBe(1);
    });

    it('appended filters use AND, not a second WHERE', () => {
        const composed = `${script.ANALYTICS_LIST_SESSIONS} AND h.user_id = $1 ORDER BY h.start_date DESC LIMIT 50`;
        expect(whereCount(composed)).toBe(1);
        expect(composed).toMatch(/AND h\.user_id = \$1/);
    });
});
