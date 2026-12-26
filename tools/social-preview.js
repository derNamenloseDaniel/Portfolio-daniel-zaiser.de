/**
 * Post-build step: own link previews per page, plus sitemap.xml and robots.txt.
 *
 * Why a build step and not the Angular Meta service: the messengers and networks that
 * draw link previews (WhatsApp, Telegram, Discord, Slack, iMessage, Facebook …) never
 * run JavaScript. They read the HTML they get and stop. This app is a client-rendered
 * SPA with a single index.html, so whatever stands in there is the preview for EVERY
 * route — a route-specific card has to exist as a real file.
 *
 * So we copy the built index.html once per page and swap the block between the
 * <!-- social:start --> / <!-- social:end --> markers (see src/index.html). Visitors get
 * that file, the same app boots and the router shows the page — only the head differs.
 * `projects.html` answers /projects without a redirect. The arcade keeps its folder and
 * carries noindex: it is shared by link and has no business in search results or the sitemap.
 *
 * Runs automatically as part of `yarn build`, so the deploy workflow picks it up.
 */
const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', 'dist', 'portfolio', 'browser');
const SITE = 'https://daniel-zaiser.de';

/** No numbers in here: networks cache previews for months. */
const PAGES = [
  {
    file: 'arcade/index.html',
    url: '/arcade',
    hidden: true,
    siteName: 'DZ Arcade',
    title: '🎮 DZ Arcade — geheime Spielesammlung',
    description:
      'Alle spielbaren Projekte von Daniel Zaiser an einem Ort: Idle-Games, Partyspiele, 3D-Experimente und Prototypen. Nur über den Link erreichbar.',
    teaser: 'Idle-Grind, Partyspiele, 3D-Experimente — such dir was aus, worauf du gerade Lust hast. Psst: nur über den Link.',
    image: 'arcade',
    alt: 'DZ Arcade — geheime Spielesammlung, mit den Emojis der einzelnen Spiele',
  },
  {
    file: 'projects.html',
    url: '/projects',
    title: 'Projekte — Daniel Zaiser',
    description:
      'Websites, Werkzeuge und Spiele von Daniel Zaiser: was es ist, wem es nützt, wie viel Zeit darin steckt. Mit Zahlen direkt von GitHub. / Websites, tools and games, with numbers straight from GitHub.',
    image: 'daniel-zaiser',
    alt: 'Daniel Zaiser — Senior Software Developer, Angular-Spezialist seit 2018',
  },
  {
    file: 'projects/learnable-maps.html',
    url: '/projects/learnable-maps',
    title: 'Lernkarten für GeoGuessr — Daniel Zaiser',
    description:
      'Karten und Quiz, die Vorwahlen, Fernstraßen, Provinzen und Leitpfosten beibringen. Was es gibt und wie es wächst, mit Live-Zahlen. / Maps and quizzes for GeoGuessr, and how they grow, in live numbers.',
    image: 'learnable-maps',
    alt: 'Weltkarte, auf der die Länder mit Lernkarten leuchten',
  },
  {
    // Next to the folder archive/ with the old site: without this file, reloading /archive
    // leads into that folder instead of to the page about it.
    file: 'archive.html',
    url: '/archive',
    title: 'Alte Webseite — Daniel Zaiser',
    description:
      'Die erste handgebaute Webseite von Daniel Zaiser (2020–2023), vollständig erhalten und benutzbar. / The first hand-built website, preserved in full.',
    image: 'daniel-zaiser',
    alt: 'Daniel Zaiser — Senior Software Developer, Angular-Spezialist seit 2018',
  },
  {
    file: 'for-recruiters.html',
    url: '/for-recruiters',
    title: 'Für Recruiter — Daniel Zaiser, Senior Software Developer (Angular)',
    description:
      'Werdegang, Kenntnisse und Zertifikate von Daniel Zaiser, Angular-Spezialist seit 2018. / Career, skills and certificates.',
    image: 'daniel-zaiser',
    alt: 'Daniel Zaiser — Senior Software Developer, Angular-Spezialist seit 2018',
  },
];

const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const head = (p) => {
  const teaser = attr(p.teaser ?? p.description.split(' / ')[0]);
  const title = attr(p.title);
  return `<title>${title}</title>
  ${p.hidden ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${SITE}${p.url}">`}
  <meta name="description" content="${attr(p.description)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${p.siteName ?? 'Daniel Zaiser'}">
  <meta property="og:locale" content="de_DE">
  <meta property="og:url" content="${SITE}${p.url}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${teaser}">
  <meta property="og:image" content="${SITE}/images/og/${p.image}.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${attr(p.alt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${teaser}">
  <meta name="twitter:image" content="${SITE}/images/og/${p.image}.jpg">`;
};

const index = path.join(DIST, 'index.html');
if (!fs.existsSync(index)) {
  console.error(`social-preview: ${index} fehlt — lief der Build durch?`);
  process.exit(1);
}

const html = fs.readFileSync(index, 'utf8');
// Start-Marker ohne "-->": der Kommentar in src/index.html erklärt darin gleich noch,
// warum es diese Datei überhaupt gibt, geht also über mehrere Zeilen.
const start = html.indexOf('<!-- social:start');
const endMark = '<!-- social:end -->';
const end = html.indexOf(endMark);
if (start < 0 || end < 0) {
  console.error('social-preview: Marker <!-- social:start/end --> fehlen in src/index.html');
  process.exit(1);
}

for (const p of PAGES) {
  if (!fs.existsSync(path.join(DIST, 'images', 'og', `${p.image}.jpg`))) {
    console.error(`social-preview: images/og/${p.image}.jpg fehlt — node tools/og-cards.js ${p.image}`);
    process.exit(1);
  }
  // Der <title> steht VOR dem Block (Angular/Tooling erwartet ihn früh) — beide ersetzen.
  const before = html.slice(0, start).replace(/<title>[\s\S]*?<\/title>\s*/, '');
  const file = path.join(DIST, p.file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, before + head(p) + html.slice(end + endMark.length));
}

// No <lastmod>: the pages draw most of their content at runtime, so any date would be a guess.
const urls = ['/', ...PAGES.filter((p) => !p.hidden).map((p) => p.url)];
fs.writeFileSync(
  path.join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE}${u}</loc></url>`).join('\n')}
</urlset>
`,
);
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`social-preview: ${PAGES.map((p) => p.file).join(', ')}, sitemap.xml, robots.txt`);
