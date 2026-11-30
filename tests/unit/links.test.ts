import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINK_PATTERN, linkHash, parseLink } from '../../src/core/links.ts';

describe('liens profonds', () => {
  it('onglet seul', () => {
    expect(linkHash({ tab: 'repas' })).toBe('#repas');
    expect(parseLink('#repas')).toEqual({ tab: 'repas' });
  });

  it('tâche et tâche d\'entretien : aller-retour', () => {
    const t = { tab: 'maison', open: { kind: 'tache', id: 'nv30' } } as const;
    const p = { tab: 'piscine', open: { kind: 'entretien', id: 'filtre-saison' } } as const;
    expect(linkHash(t)).toBe('#maison/tache/nv30');
    expect(parseLink(linkHash(t))).toEqual(t);
    expect(parseLink(linkHash(p))).toEqual(p);
  });

  it('adresse inconnue ou mal formée : onglet Maison', () => {
    for (const h of ['', '#', '#inconnu', '#maison/autre/nv30', '#maison/tache/', '#maison/tache/NV30', '#maison/tache/a b', '#piscine/tache/x/y', 'javascript:alert(1)']) {
      expect(parseLink(h)).toEqual({ tab: 'maison' });
    }
  });

  it('identifiant hors format : lien vers l\'onglet seul', () => {
    expect(linkHash({ tab: 'piscine', open: { kind: 'tache', id: 'Pas_Valide' } })).toBe('#piscine');
  });

  it('le service worker accepte exactement le même format', () => {
    const sw = readFileSync(new URL('../../src/sw/sw-template.js', import.meta.url), 'utf8');
    const m = /const hash = (\/\^#.+?\$\/)\.test\(raw\)/.exec(sw);
    expect(m, 'expression du service worker introuvable').not.toBeNull();
    const body = m![1]!.slice(1, -1);
    const swPattern = new RegExp(body);
    for (const h of ['#maison', '#piscine/entretien/pompe', '#maison/tache/nv30', '#x/tache/a', '#maison/autre/x', '#maison/tache/A', `#maison/tache/${'a'.repeat(61)}`]) {
      expect(swPattern.test(h), h).toBe(LINK_PATTERN.test(h));
    }
  });
});
