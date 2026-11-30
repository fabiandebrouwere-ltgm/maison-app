// Liens profonds : l'adresse (#onglet ou #onglet/type/id) qu'ouvre une notification.
//   #maison/tache/nv30          onglet Maison, feuille « Marquer comme fait » de la tâche nv30
//   #piscine/entretien/pompe    onglet Piscine, feuille de la tâche d'entretien « pompe »
//   #repas                      onglet seul
// Le service worker n'accepte que ce format (même expression régulière que LINK_PATTERN).

export type Tab = 'maison' | 'piscine' | 'repas' | 'stats';
export const TABS: readonly Tab[] = ['maison', 'piscine', 'repas', 'stats'];

/** Tâche de tasks.json (`tache`) ou tâche d'entretien calculée de la piscine (`entretien`). */
export type LinkKind = 'tache' | 'entretien';

export interface LinkTarget {
  tab: Tab;
  open?: { kind: LinkKind; id: string };
}

/** Recopiée dans src/sw/sw-template.js : à modifier aux deux endroits. */
export const LINK_PATTERN = /^#([a-z]+)(?:\/(tache|entretien)\/([a-z0-9-]{1,60}))?$/;

/** Un identifiant hors format (impossible après validation) donne un lien vers l'onglet seul. */
export function linkHash(target: LinkTarget): string {
  const full = target.open ? `#${target.tab}/${target.open.kind}/${target.open.id}` : '';
  return full && LINK_PATTERN.test(full) ? full : `#${target.tab}`;
}

/** Lit l'adresse ; tout ce qui n'est pas reconnu ramène à l'onglet Maison. */
export function parseLink(hash: string): LinkTarget {
  const m = LINK_PATTERN.exec(hash);
  const tab = m && (TABS as readonly string[]).includes(m[1] ?? '') ? (m[1] as Tab) : null;
  if (!m || !tab) return { tab: 'maison' };
  return m[2] && m[3] ? { tab, open: { kind: m[2] as LinkKind, id: m[3] } } : { tab };
}
