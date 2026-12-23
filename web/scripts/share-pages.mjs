// Après le build de la démo : une vraie page par adresse publique (réponse 200, titre et aperçu de lien à elle).
// Sans cela, GitHub Pages répond 404 partout sauf à l'accueil. Lancé par `npm run build:demo`.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

/** Adresse publique de la démo ; `--base-href` dans package.json en est le chemin. */
const SITE = 'https://tzenf.github.io/mixin/';
const DIST = new URL('../dist/web/browser/', import.meta.url);

/** Pages publiques à adresse fixe, en plus de l'accueil. Titres : les mêmes que dans app.routes.ts. */
const PAGES = [
  {
    path: 'projet',
    title: 'Le projet · Mixin',
    description:
      'Contexte, choix techniques, difficulté réglée et vidéo d’une minute : comment Mixin a été conçu.',
  },
  {
    path: 'a-propos',
    title: 'À propos et confidentialité · Mixin',
    description:
      'Mixin est un projet personnel : origine des données, confidentialité et usage de YouTube.',
  },
  {
    path: 'connexion',
    title: 'Connexion · Mixin',
    description: 'Ouvrir la démo de Mixin : un vrai set, modifiable librement, sans compte.',
  },
];

/** Remplace un passage qui doit exister une seule fois ; s'arrête sinon, pour ne rien publier à moitié. */
function replaceOnce(html, pattern, replacement) {
  const found = html.match(new RegExp(pattern, 'g'))?.length ?? 0;
  if (found !== 1) throw new Error(`index.html : ${pattern} trouvé ${found} fois au lieu d'une.`);
  return html.replace(new RegExp(pattern), () => replacement);
}

/** Balise meta, avec son texte protégé. */
function meta(attribute, name, content) {
  const safe = content.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  return `<meta ${attribute}="${name}" content="${safe}">`;
}

/** Remplace la balise meta de ce nom. */
function setMeta(html, attribute, name, content) {
  return replaceOnce(html, `<meta\\s+${attribute}="${name}"[^>]*>`, meta(attribute, name, content));
}

/** Ajoute l'adresse de la page à son aperçu de lien. */
function setUrl(html, url) {
  return replaceOnce(html, '</head>', `  ${meta('property', 'og:url', url)}\n</head>`);
}

/** Écrit une page du site, en créant son dossier. */
function write(file, html) {
  const target = new URL(file, DIST);
  mkdirSync(new URL('./', target), { recursive: true });
  writeFileSync(target, html);
}

const source = readFileSync(new URL('index.html', DIST), 'utf8');

// Les robots d'aperçu ne suivent pas les adresses relatives : l'image devient une adresse complète.
const image = source.match(/<meta\s+property="og:image"\s+content="([^"]+)"/)?.[1] ?? '';
if (!image || !existsSync(new URL(image, DIST))) {
  throw new Error(`Image d'aperçu introuvable dans le site construit : « ${image} ».`);
}
const base = setMeta(source, 'property', 'og:image', new URL(image, SITE).href);

const home = setUrl(base, SITE);
write('index.html', home);
// Pour les adresses que Pages ne peut pas connaître (/playlists/…) : la page s'affiche, en réponse 404.
write('404.html', home);

for (const { path, title, description } of PAGES) {
  let html = replaceOnce(base, '<title>[^<]*</title>', `<title>${title}</title>`);
  html = setMeta(html, 'name', 'description', description);
  html = setMeta(html, 'property', 'og:title', title);
  html = setMeta(html, 'property', 'og:description', description);
  html = setUrl(html, `${SITE}${path}/`);
  write(`${path}/index.html`, html);
}

console.log(`Pages écrites : accueil, 404, ${PAGES.map((page) => page.path).join(', ')}.`);
