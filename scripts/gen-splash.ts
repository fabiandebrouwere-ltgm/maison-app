// Génère les écrans de lancement iOS (public/splash/) à partir de public/icons/icon-512.png.
// À relancer seulement si l'icône, le fond ou la liste des iPhone change :
//   npm run gen-splash            (Chromium de Playwright)
//   CHROME_PATH=/usr/bin/google-chrome npm run gen-splash
// L'icône est centrée dans la zone sous la barre d'état, exactement comme l'écran de démarrage
// de la page (#boot dans index.html) : le passage de l'un à l'autre ne bouge pas.
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { SPLASH_BG, SPLASH_DEVICES, SPLASH_ICON_PT, splashFile, type SplashTheme } from './splash-devices.ts';

const icon = `data:image/png;base64,${readFileSync('public/icons/icon-512.png').toString('base64')}`;
const radius = Math.round(SPLASH_ICON_PT * 0.2237);

rmSync('public/splash', { recursive: true, force: true });
mkdirSync('public/splash', { recursive: true });

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
try {
  for (const d of SPLASH_DEVICES) {
    const page = await browser.newPage({ viewport: { width: d.w, height: d.h }, deviceScaleFactor: d.dpr });
    for (const theme of ['light', 'dark'] as SplashTheme[]) {
      const top = d.statusBar + (d.h - d.statusBar - SPLASH_ICON_PT) / 2;
      await page.setContent(`<!doctype html><html><body style="margin:0;background:${SPLASH_BG[theme]};height:${d.h}px">
        <img src="${icon}" style="position:absolute;left:${(d.w - SPLASH_ICON_PT) / 2}px;top:${top}px;width:${SPLASH_ICON_PT}px;height:${SPLASH_ICON_PT}px;border-radius:${radius}px">
      </body></html>`);
      await page.locator('img').evaluate((img: HTMLImageElement) => img.decode());
      await page.screenshot({ path: `public/${splashFile(d, theme)}`, type: 'png' });
    }
    await page.close();
    console.log(`${d.w}×${d.h} @${d.dpr}x (${d.models})`);
  }
} finally {
  await browser.close();
}
