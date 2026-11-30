import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import preact from '@preact/preset-vite';
import { defineConfig, type Plugin } from 'vite';
import { splashLinks } from './scripts/splash-devices.ts';

const commit = (() => {
  try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return 'local'; }
})();
const version = `${new Date().toISOString().slice(0, 10)}-${commit}`;

/**
 * Politique de sécurité du contenu, ajoutée seulement au build (le serveur de dev a besoin de scripts inline).
 * Seuls les scripts de l'app s'exécutent, et le réseau ne sort que vers api.github.com :
 * même en cas d'injection, le jeton ne peut pas être envoyé ailleurs.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self' https://api.github.com",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

function securityHeaders(): Plugin {
  return {
    name: 'maison-csp',
    apply: 'build',
    transformIndexHtml: (html) => html.replace(
      '<meta charset="utf-8">',
      `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${CSP}">\n  <meta name="referrer" content="no-referrer">`,
    ),
  };
}

/** Écrans de lancement iOS : balises générées depuis la liste des iPhone (scripts/splash-devices.ts). */
function splashScreens(): Plugin {
  return {
    name: 'maison-splash',
    transformIndexHtml: (html) => html.replace('<!-- écrans de lancement -->', splashLinks()),
  };
}

const listFiles = (dir: string, prefix = ''): string[] => readdirSync(dir).flatMap((f) => {
  const full = path.join(dir, f);
  return statSync(full).isDirectory() ? listFiles(full, `${prefix}${f}/`) : [`${prefix}${f}`];
});

/** Génère sw.js avec la liste exacte des fichiers du build et une version unique. */
function serviceWorker(): Plugin {
  return {
    name: 'maison-sw',
    apply: 'build',
    generateBundle(_opts, bundle) {
      // Les écrans de lancement (~1 Mo) ne sont pas mis en cache : iOS les garde lui-même à l'installation.
      const files = [...Object.keys(bundle), ...listFiles('public'), 'index.html']
        .filter((f) => !f.endsWith('.map') && f !== 'sw.js' && !f.startsWith('splash/'));
      const assets = ['./', ...new Set(files.map((f) => `./${f}`))];
      const template = readFileSync('src/sw/sw-template.js', 'utf8');
      if (!template.includes("const VERSION = '__VERSION__';") || !template.includes('const ASSETS = __ASSETS__;')) {
        this.error('sw-template.js : marqueurs __VERSION__ / __ASSETS__ introuvables');
      }
      const source = template
        .replace("const VERSION = '__VERSION__';", `const VERSION = ${JSON.stringify(version)};`)
        .replace('const ASSETS = __ASSETS__;', `const ASSETS = ${JSON.stringify(assets, null, 2)};`);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [preact(), securityHeaders(), splashScreens(), serviceWorker()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: { target: 'es2022', sourcemap: false },
  preview: { port: 4173, strictPort: true },
});
