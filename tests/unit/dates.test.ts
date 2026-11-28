import { describe, expect, it } from 'vitest';
import { addMonths, daysBetween, isISODate, localNow, mondayOf, shortDate, weeklyDue, withFirst } from '../../src/core/dates.ts';

describe('dates', () => {
  it('addMonths gère les fins de mois', () => {
    expect(addMonths('2026-10-10', 6)).toBe('2027-04-10');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2027-08-31', 10)).toBe('2028-06-30');
    expect(addMonths('2027-04-10', -6)).toBe('2026-10-10');
  });

  it("daysBetween traverse le changement d'heure", () => {
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(daysBetween('2027-03-29', '2027-03-27')).toBe(-2);
  });

  it('weeklyDue fait glisser une échéance manquée', () => {
    expect(weeklyDue('2026-12-01', '2026-12-01')).toBe('2026-12-01');
    expect(weeklyDue('2026-12-01', '2026-12-03')).toBe('2026-12-08');
    expect(weeklyDue('2026-12-01', '2026-12-16')).toBe('2026-12-22');
  });

  it('mondayOf', () => {
    expect(mondayOf('2026-11-28')).toBe('2026-11-23'); // samedi
    expect(mondayOf('2026-11-29')).toBe('2026-11-23'); // dimanche
    expect(mondayOf('2026-11-23')).toBe('2026-11-23');
  });

  it('localNow donne la date, le jour et l\'heure de Bruxelles (hiver et été)', () => {
    expect(localNow('Europe/Brussels', new Date('2026-11-30T18:30:00Z'))).toEqual({ date: '2026-11-30', weekday: 1, hour: 19 });
    expect(localNow('Europe/Brussels', new Date('2027-06-01T16:10:00Z'))).toEqual({ date: '2027-06-01', weekday: 2, hour: 18 });
    expect(localNow('Europe/Brussels', new Date('2026-12-31T23:30:00Z')).date).toBe('2027-01-01');
  });

  it('affichage français avec « 1er »', () => {
    expect(withFirst('mardi 1 déc.')).toBe('mardi 1er déc.');
    expect(withFirst('1 septembre 2027')).toBe('1er septembre 2027');
    expect(withFirst('11 septembre')).toBe('11 septembre');
    expect(shortDate('2027-09-01')).toBe('1er sept. 2027');
  });

  it('isISODate', () => {
    expect(isISODate('2026-11-28')).toBe(true);
    expect(isISODate('2026-13-01')).toBe(true); // Date.UTC accepte : le format suffit pour nos fichiers
    expect(isISODate('28/11/2026')).toBe(false);
    expect(isISODate(20261128)).toBe(false);
  });
});
