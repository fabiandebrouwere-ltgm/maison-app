import { describe, expect, it } from 'vitest';
import { chooseBy, computeStats, cookedShare, emptyMeals, foodbagShare, mergeDays, setMeal, toggleFoodbag } from '../../src/core/meals.ts';
import type { MealsDoc } from '../../src/core/types.ts';

const sample: MealsDoc = {
  version: 1,
  days: {
    '2026-11-22': { breakfast: { by: 'me' }, lunch: { by: 'na' }, dinner: { by: 'me', foodbag: true } },
    '2026-11-23': { breakfast: { by: 'me' }, lunch: { by: 'other' }, dinner: { by: 'other', foodbag: true } },
    '2026-11-24': { breakfast: { by: 'me' }, lunch: { by: 'na' }, dinner: { by: 'me', foodbag: true } },
    '2026-11-25': { breakfast: { by: 'other' }, lunch: { by: 'na' }, dinner: { by: 'me' } },
    '2026-11-26': { breakfast: { by: 'me' }, lunch: { by: 'na' }, dinner: { by: 'me', foodbag: true } },
    '2026-11-27': { breakfast: { by: 'me' }, dinner: { by: 'na' } },
    '2026-11-28': { lunch: { by: 'me', foodbag: true }, dinner: { by: 'na' } },
    '2026-10-01': { dinner: { by: 'other' } },
  },
};

describe('saisie des repas', () => {
  it('toucher le choix sélectionné l\'efface', () => {
    expect(chooseBy(undefined, 'me')).toEqual({ by: 'me' });
    expect(chooseBy({ by: 'me' }, 'me')).toBeUndefined();
    expect(chooseBy({ by: 'me', foodbag: true }, 'other')).toEqual({ by: 'other', foodbag: true });
    expect(chooseBy({ by: 'me', foodbag: true }, 'na')).toEqual({ by: 'na' });
  });

  it('Foodbag : « Moi » par défaut, impossible en N.A.', () => {
    expect(toggleFoodbag(undefined)).toEqual({ by: 'me', foodbag: true });
    expect(toggleFoodbag({ by: 'other' })).toEqual({ by: 'other', foodbag: true });
    expect(toggleFoodbag({ by: 'other', foodbag: true })).toEqual({ by: 'other' });
    expect(toggleFoodbag({ by: 'na' })).toEqual({ by: 'na' });
  });

  it('setMeal supprime un jour vide et ne modifie pas l\'original', () => {
    const d1 = setMeal(emptyMeals(), '2026-11-28', 'lunch', { by: 'me' });
    expect(d1.days['2026-11-28']).toEqual({ lunch: { by: 'me' } });
    const d2 = setMeal(d1, '2026-11-28', 'lunch', undefined);
    expect(d2.days).toEqual({});
    expect(d1.days['2026-11-28']).toEqual({ lunch: { by: 'me' } });
  });

  it('mergeDays : les jours modifiés localement gagnent', () => {
    const remote: MealsDoc = { version: 1, days: { a: { lunch: { by: 'me' } }, b: { lunch: { by: 'na' } } } };
    const local: MealsDoc = { version: 1, days: { a: { lunch: { by: 'other' } } } };
    expect(mergeDays(remote, local, ['a', 'b']).days).toEqual({ a: { lunch: { by: 'other' } } });
    expect(mergeDays(remote, local, ['a']).days).toEqual({ a: { lunch: { by: 'other' } }, b: { lunch: { by: 'na' } } });
  });
});

describe('statistiques', () => {
  it('7 jours : 80 % Foodbag, 77 % de tous les repas (N.A. exclus)', () => {
    const s = computeStats(sample, '7', '2026-11-28');
    expect(s.all).toEqual({ me: 10, other: 3, na: 6, fbMe: 4, fbOther: 1 });
    expect(foodbagShare(s.all)).toBeCloseTo(0.8);
    expect(cookedShare(s.all)).toBeCloseTo(10 / 13);
    expect([s.logged, s.possible]).toEqual([19, 21]);
    expect(s.byMeal.lunch).toEqual({ me: 1, other: 1, na: 4, fbMe: 1, fbOther: 0 });
  });

  it('« Tout » démarre au premier jour saisi', () => {
    const s = computeStats(sample, 'all', '2026-11-28');
    expect(s.start).toBe('2026-10-01');
    expect(s.possible).toBe(59 * 3);
    expect(cookedShare(s.all)).toBeCloseTo(10 / 14);
  });

  it('aucune donnée : parts nulles', () => {
    const s = computeStats(emptyMeals(), '30', '2026-11-28');
    expect(foodbagShare(s.all)).toBeNull();
    expect(cookedShare(s.all)).toBeNull();
  });

  it('ignore les jours futurs', () => {
    const s = computeStats({ version: 1, days: { '2026-12-25': { dinner: { by: 'me' } } } }, 'all', '2026-11-28');
    expect(s.logged).toBe(0);
  });
});
