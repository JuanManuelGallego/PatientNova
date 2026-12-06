import { describe, expect, it } from 'vitest';
import { formatDate, formatDayMonth, formatTime, formatWhen, zoneLabel } from '../../../src/i18n/format.js';

const AT = new Date('2026-12-05T14:30:00Z');
const BOGOTA = 'America/Bogota';

describe('formatters', () => {
  it('write Spanish with "a. m." and no full stop after it', () => {
    expect(formatDate('es', AT, BOGOTA, true)).toBe('sábado, 5 de diciembre de 2026');
    expect(formatTime('es', AT, BOGOTA)).toBe('09:30 a. m.');
    expect(formatWhen('es', AT, BOGOTA)).toBe('sábado, 5 de diciembre de 2026, 09:30 a. m.');
    expect(formatDayMonth('es', AT, BOGOTA)).toBe('5 de diciembre');
  });

  it('write English on a 12-hour clock and French on a 24-hour clock', () => {
    expect(formatTime('en', AT, BOGOTA)).toBe('9:30 AM');
    expect(formatTime('fr', new Date('2026-12-05T19:30:00Z'), BOGOTA)).toBe('14 h 30');
    expect(formatDate('en', AT, BOGOTA, true)).toBe('Saturday, December 5, 2026');
  });
});

describe('zoneLabel', () => {
  it('names the zones providers pick by their place', () => {
    expect(zoneLabel('es', 'America/Bogota')).toBe('hora de Colombia');
    expect(zoneLabel('es', 'Europe/Madrid')).toBe('hora de España');
    expect(zoneLabel('es', 'UTC')).toBe('hora UTC');
  });

  it('falls back to the city of any other zone', () => {
    expect(zoneLabel('es', 'America/Costa_Rica')).toBe('hora de Costa Rica');
  });
});
