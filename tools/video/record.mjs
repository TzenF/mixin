// Filme la présentation de Mixin sur la version locale, puis l'assemble en MP4 avec ffmpeg.
// Usage : node record.mjs fr|en  (session créée avant par `node login.mjs`).
// Le set montré est une COPIE du set d'origine, supprimée à la fin : les vraies données ne changent pas.
import { execFileSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { TEXTS } from './texts.mjs';

const APP = 'http://localhost:4200';
const SOURCE_SET = 'pop-dance/house gp';
const lang = process.argv[2] === 'en' ? 'en' : 'fr';
const t = TEXTS[lang];
const OUT = new URL('./out/', import.meta.url).pathname;
const FRAMES = `${OUT}frames-${lang}/`;

/** Curseur visible et légende, ajoutés à chaque page (Playwright ne filme pas le curseur). */
function overlayScript() {
  const install = () => {
    if (document.getElementById('rec-cursor')) return;
    const style = document.createElement('style');
    style.textContent = `
      #rec-cursor { position: fixed; z-index: 99999; width: 22px; height: 22px; margin: -11px 0 0 -11px;
        border-radius: 50%; background: rgba(255,255,255,.9); box-shadow: 0 0 0 3px rgba(0,0,0,.45);
        pointer-events: none; transition: transform .12s; left: -50px; top: -50px; }
      #rec-cursor.down { transform: scale(.7); }
      #rec-caption { position: fixed; z-index: 99998; left: 40px; bottom: 36px; max-width: 640px;
        padding: 18px 24px; border-radius: 20px; background: rgba(6,7,12,.88);
        border: 1px solid rgba(255,255,255,.14); pointer-events: none;
        opacity: 0; transform: translateY(12px); transition: opacity .35s, transform .35s; }
      #rec-caption.right { left: auto; right: 40px; }
      #rec-caption.on { opacity: 1; transform: none; }
      #rec-caption b { display: block; font: 700 34px/1 'Big Shoulders Display', sans-serif;
        text-transform: uppercase; color: #fff; }
      #rec-caption span { display: block; margin-top: 8px; font: 17px/1.4 Inter, sans-serif; color: #c9cde0; }
      #rec-end { position: fixed; inset: 0; z-index: 99997; display: grid; place-content: center; gap: 18px;
        text-align: center; background: #05060a; opacity: 0; transition: opacity .5s; pointer-events: none; }
      #rec-end.on { opacity: 1; }
      #rec-end b { font: 700 120px/0.9 'Big Shoulders Display', sans-serif; text-transform: uppercase; color: #fff; }
      #rec-end span { font: 26px/1.6 Inter, sans-serif; color: #c9cde0; }
      #rec-end em { font-style: normal; color: #5ee0ea; }`;
    document.head.append(style);
    const cursor = document.createElement('div');
    cursor.id = 'rec-cursor';
    const caption = document.createElement('div');
    caption.id = 'rec-caption';
    caption.innerHTML = '<b></b><span></span>';
    const end = document.createElement('div');
    end.id = 'rec-end';
    document.body.append(cursor, caption, end);
    addEventListener('mousemove', (e) => { cursor.style.left = `${e.clientX}px`; cursor.style.top = `${e.clientY}px`; }, true);
    addEventListener('mousedown', () => cursor.classList.add('down'), true);
    addEventListener('mouseup', () => cursor.classList.remove('down'), true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
}

/** Attend `ms` millisecondes (le temps passé à l'écran). */
const hold = (page, ms) => page.waitForTimeout(ms);

/** Affiche une légende (titre, phrase) en bas à gauche. */
async function caption(page, [title, text], side = 'left') {
  await page.evaluate(([a, b, side]) => {
    const box = document.getElementById('rec-caption');
    box.classList.toggle('right', side === 'right');
    box.querySelector('b').textContent = a;
    box.querySelector('span').textContent = b;
    box.classList.add('on');
  }, [title, text, side]);
}

/** Cache la légende. */
async function hideCaption(page) {
  await page.evaluate(() => document.getElementById('rec-caption')?.classList.remove('on'));
  await hold(page, 350);
}

let mouse = { x: 640, y: 360 };

/** Déplace le curseur en douceur jusqu'au centre de l'élément. */
async function moveTo(page, locator, steps = 30) {
  const box = await locator.boundingBox();
  const target = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(target.x, target.y, { steps });
  mouse = target;
}

/** Va sur l'élément et clique dessus, comme une personne. */
async function clickOn(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  await moveTo(page, locator);
  await hold(page, 250);
  await page.mouse.down();
  await hold(page, 90);
  await page.mouse.up();
}

/** Fait défiler la page en douceur jusqu'à mettre l'élément à `offset` px du haut. */
async function scrollTo(page, locator, offset = 160) {
  const top = await locator.evaluate((el, o) => el.getBoundingClientRect().top + scrollY - o, offset);
  await page.evaluate((y) => scrollTo({ top: y, behavior: 'smooth' }), top);
  await hold(page, 900);
}

/** Enregistre les images envoyées par le navigateur, avec leur instant, pour un montage net. */
async function startCapture(page) {
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    frames.push({ data, time: metadata.timestamp });
    await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080 });
  return {
    async stop() {
      await cdp.send('Page.stopScreencast');
      return frames;
    },
  };
}

/** Écrit les images et la liste ffmpeg (durée de chaque image), puis encode le MP4. */
async function encode(frames, endTime) {
  await rm(FRAMES, { recursive: true, force: true });
  await mkdir(FRAMES, { recursive: true });
  const lines = [];
  for (let i = 0; i < frames.length; i++) {
    const name = `f${String(i).padStart(5, '0')}.jpg`;
    await writeFile(FRAMES + name, Buffer.from(frames[i].data, 'base64'));
    const next = i + 1 < frames.length ? frames[i + 1].time : endTime;
    lines.push(`file '${name}'`, `duration ${Math.max(next - frames[i].time, 0.001).toFixed(4)}`);
  }
  lines.push(`file 'f${String(frames.length - 1).padStart(5, '0')}.jpg'`);
  await writeFile(FRAMES + 'list.txt', lines.join('\n'));
  const output = `${OUT}mixin-${lang}.mp4`;
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', FRAMES + 'list.txt',
    '-vf', 'scale=1920:1080:flags=lanczos,fps=30,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-movflags', '+faststart', output,
  ]);
  return output;
}

const browser = await chromium.launch();
const context = await browser.newContext({
  storageState: new URL('./.auth/state.json', import.meta.url).pathname,
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1.5,
});
const api = context.request;
const sets = await (await api.get(`${APP}/api/playlists`)).json();
const source = sets.find((s) => s.name === SOURCE_SET);
if (!source) throw new Error(`Set « ${SOURCE_SET} » introuvable`);
const copy = await (await api.post(`${APP}/api/playlists/${source.id}/copy`)).json();
await api.patch(`${APP}/api/playlists/${copy.id}`, { data: { name: SOURCE_SET } });
console.log('Copie de travail créée :', copy.id);

let page;
try {
  await context.addInitScript(overlayScript);
  await context.addInitScript((id) => localStorage.setItem('currentPlaylistId', id), copy.id);
  page = await context.newPage();
  await page.goto(`${APP}/`);
  await page.waitForLoadState('networkidle');
  await hold(page, 800);
  await mkdir(OUT, { recursive: true });
  const capture = await startCapture(page);

  // 1. Accueil.
  await caption(page, t.home);
  await hold(page, 4200);
  await hideCaption(page);

  // 2. Le set : disque, transitions, saut de tempo.
  await page.goto(`${APP}/playlists/${copy.id}`);
  await page.waitForLoadState('networkidle');
  await caption(page, t.set);
  await hold(page, 3500);
  const warning = page.locator('[data-testid=transition-text]', { hasText: '⚠' }).first();
  await hideCaption(page);
  await scrollTo(page, warning, 380);
  await caption(page, t.set, 'right');
  await moveTo(page, warning);
  await hold(page, 3500);
  await hideCaption(page);

  // 3. Suggestions : un clic enchaîne sur le suivant.
  const detail = await (await api.get(`${APP}/api/playlists/${copy.id}`)).json();
  await page.goto(`${APP}/suggestions/${detail.items[7].track.id}`);
  await page.waitForLoadState('networkidle');
  await scrollTo(page, page.locator('[data-testid=suggestions]'), 330);
  await caption(page, t.suggestions, 'right');
  await hold(page, 2500);
  await clickOn(page, page.locator('[data-testid=suggestion]').first());
  await page.waitForLoadState('networkidle');
  await hold(page, 600);
  await scrollTo(page, page.locator('[data-testid=suggestions]'), 330);
  await hold(page, 2800);
  await hideCaption(page);

  // 4. Réparer : ce qui passe entre deux morceaux, inséré au bon endroit.
  await page.goto(`${APP}/playlists/${copy.id}`);
  await page.waitForLoadState('networkidle');
  const warnRow = page.locator('[data-testid=transition-text]', { hasText: '⚠' }).first();
  await scrollTo(page, warnRow, 300);
  await caption(page, t.repair, 'right');
  const addHere = page.locator('[data-testid=transition]', { has: warnRow }).locator('[data-testid=add-here]');
  await clickOn(page, addHere);
  await hold(page, 1800);
  await clickOn(page, page.locator('[data-testid=find-path]'));
  const found = page.locator('[data-testid=insert-path], [data-testid=no-path]').first();
  await found.waitFor({ timeout: 30000 });
  await hold(page, 1500);
  if (await page.locator('[data-testid=insert-path]').count()) {
    await clickOn(page, page.locator('[data-testid=insert-path]').first());
  }
  await hold(page, 3000);
  await hideCaption(page);

  // 5. Courbe du BPM : glisser un point déplace le morceau.
  const curve = page.locator('[data-testid=curve-svg]');
  await scrollTo(page, curve, 140);
  await caption(page, t.curve);
  const markers = page.locator('[data-testid=curve-marker]');
  const last = markers.last();
  await moveTo(page, last);
  await page.mouse.down();
  const first = await markers.first().boundingBox();
  await page.mouse.move(first.x - 4, first.y + first.height / 2, { steps: 45 });
  await page.mouse.up();
  await hold(page, 3200);
  await hideCaption(page);

  // 6. Explorer.
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' }));
  await hold(page, 600);
  await clickOn(page, page.locator('nav a', { hasText: /explorer/i }));
  await page.waitForLoadState('networkidle');
  await caption(page, t.explore, 'right');
  await hold(page, 2500);
  await page.evaluate(() => scrollBy({ top: 520, behavior: 'smooth' }));
  await hold(page, 3500);
  await hideCaption(page);

  // 7. Fin.
  await page.evaluate((lines) => {
    const end = document.getElementById('rec-end');
    document.getElementById('rec-cursor').style.display = 'none';
    end.innerHTML = `<b>Mixin</b><span>${lines.join('<br>')}</span>`;
    end.classList.add('on');
  }, t.end);
  await hold(page, 4000);

  const frames = await capture.stop();
  const endTime = frames.at(-1).time + 0.5;
  console.log(`${frames.length} images, ${(endTime - frames[0].time).toFixed(1)} s`);
  console.log('Vidéo :', await encode(frames, endTime));
} catch (error) {
  await page?.screenshot({ path: `${OUT}erreur.png` }).catch(() => {});
  throw error;
} finally {
  await api.delete(`${APP}/api/playlists/${copy.id}`);
  console.log('Copie de travail supprimée.');
  await browser.close();
}
