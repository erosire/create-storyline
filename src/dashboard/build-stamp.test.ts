import { describe, expect, it } from 'vitest';
import { formatBuildStamp } from './build-stamp';

describe('formatBuildStamp — the topbar release stamp', () => {
    it('formats month, day, hour, minute and second as MM.DD.HHMMSS', () => {
        expect(formatBuildStamp(new Date(2026, 11, 3, 18, 30, 45))).toBe('12.03.183045');
    });

    it('pads every part to its fixed width', () => {
        expect(formatBuildStamp(new Date(2026, 0, 5, 4, 5, 6))).toBe('01.05.040506');
    });
});
