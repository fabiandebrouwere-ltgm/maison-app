// Génère une paire de clés VAPID et l'écrit dans le résumé de l'exécution GitHub Actions
// (visible seulement par le propriétaire du repo privé). À lancer une seule fois.
import { appendFileSync } from 'node:fs';
import { generateVAPIDKeys } from 'web-push';

const k = generateVAPIDKeys();
const summary = [
  '## Clés de notification',
  '',
  'Copie ces deux valeurs dans **Settings → Secrets and variables → Actions → New repository secret**,',
  'puis supprime cette exécution (menu ··· → Delete workflow run).',
  '',
  '| Nom du secret | Valeur |',
  '|---|---|',
  `| \`VAPID_PUBLIC_KEY\` | \`${k.publicKey}\` |`,
  `| \`VAPID_PRIVATE_KEY\` | \`${k.privateKey}\` |`,
  '',
  "Ne relance pas ce workflow : de nouvelles clés obligeraient à réactiver les notifications dans l'app.",
].join('\n');

if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  console.log("Clés générées : voir le résumé de l'exécution.");
} else {
  console.log(summary);
}
