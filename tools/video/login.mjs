// Ouvre la version locale dans une fenêtre : l'auteur s'y connecte, puis la session est gardée dans .auth/.
// Le script ne voit ni ne tape aucun mot de passe : il attend seulement que /api/auth/me réponde.
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const APP = 'http://localhost:4200';
const STATE = new URL('./.auth/state.json', import.meta.url).pathname;

/** Vrai quand la page a une session ouverte. */
async function loggedIn(page) {
  return page.evaluate(async () => (await fetch('/api/auth/me')).ok).catch(() => false);
}

const browser = await chromium.launch({ headless: false });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
await page.goto(`${APP}/connexion`);
console.log('Connecte-toi dans la fenêtre ouverte ; elle se fermera toute seule.');
const deadline = Date.now() + 10 * 60 * 1000;
while (!(await loggedIn(page))) {
  if (Date.now() > deadline) {
    console.error('Pas de connexion après 10 minutes : abandon.');
    await browser.close();
    process.exit(1);
  }
  await page.waitForTimeout(1500);
}
await mkdir(new URL('./.auth/', import.meta.url), { recursive: true });
await context.storageState({ path: STATE });
console.log('Session gardée dans tools/video/.auth/ (ignoré par git).');
await browser.close();
