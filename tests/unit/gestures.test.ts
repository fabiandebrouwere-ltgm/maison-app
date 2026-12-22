import { describe, expect, it } from 'vitest';
import { sheetDragIntent } from '../../src/app/gestures.ts';
import { lockAxis, neighbourTab, rowOffset, rowSwipeCommits, tabDelta, tabSwipeDirection } from '../../src/app/gestures.ts';
import { reloadDecision } from '../../src/app/update.ts';

describe('gestes', () => {
  it('direction du geste après la zone morte', () => {
    expect(lockAxis(5, 3)).toBeNull();
    expect(lockAxis(-30, 5)).toBe('x');
    expect(lockAxis(12, 14)).toBe('y');
  });

  it('balayage d\'onglet : geste franc seulement', () => {
    expect(tabSwipeDirection(-80, 10, 300)).toBe(1);
    expect(tabSwipeDirection(80, -10, 300)).toBe(-1);
    expect(tabSwipeDirection(-50, 0, 200)).toBe(0); // trop court
    expect(tabSwipeDirection(-80, 50, 300)).toBe(0); // trop en diagonale
    expect(tabSwipeDirection(-200, 0, 900)).toBe(0); // trop lent
  });

  it('onglets voisins, sans boucle', () => {
    expect(neighbourTab('maison', 1)).toBe('piscine');
    expect(neighbourTab('maison', -1)).toBeNull();
    expect(neighbourTab('stats', 1)).toBeNull();
    expect(tabDelta('stats', 'piscine')).toBe(-1);
    expect(tabDelta('repas', 'repas')).toBe(0);
  });

  it('balayage d\'une ligne pour « Fait »', () => {
    expect(rowSwipeCommits(-150, 360, 600)).toBe(true); // > 40 %
    expect(rowSwipeCommits(-100, 360, 600)).toBe(false);
    expect(rowSwipeCommits(-60, 360, 80)).toBe(true); // coup sec
    expect(rowSwipeCommits(200, 360, 100)).toBe(false); // vers la droite
  });

  it('la ligne suit le doigt puis résiste', () => {
    expect(rowOffset(30, 300)).toBe(0);
    expect(rowOffset(-100, 300)).toBe(-100);
    expect(rowOffset(-250, 300)).toBe(-(210 + 40 * 0.25));
  });
});

describe('nouvelle version', () => {
  const base = { hidden: false, msSinceVisible: 500, interacted: false, sheetOpen: false };
  it('recharge à l\'ouverture ou en arrière-plan', () => {
    expect(reloadDecision(base)).toBe('now');
    expect(reloadDecision({ ...base, hidden: true, interacted: true, sheetOpen: true })).toBe('now');
  });
  it('attend si Fabian utilise l\'app', () => {
    expect(reloadDecision({ ...base, interacted: true })).toBe('later');
    expect(reloadDecision({ ...base, sheetOpen: true })).toBe('later');
    expect(reloadDecision({ ...base, msSinceVisible: 5000 })).toBe('later');
  });
});

describe('fermer une feuille en glissant son contenu', () => {
  it('seulement un geste franc vers le bas', () => {
    expect(sheetDragIntent(0, 4)).toBe('wait'); // doigt qui tremble sur un bouton
    expect(sheetDragIntent(2, 9)).toBe('drag');
    expect(sheetDragIntent(0, -9)).toBe('no');
    expect(sheetDragIntent(12, 8)).toBe('no');
  });
});
