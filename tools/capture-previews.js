/**
 * Captures the hover-preview screenshots for the projects page.
 *
 * Visits every live demo listed below and writes an 800x420 webp to
 * public/images/previews/projects/<repo-name>.webp — the projects page shows these on
 * card hover (see the `preview` flag in src/app/data/projects.ts).
 *
 * Usage:  node tools/capture-previews.js [name...]   all, or only the named ones
 *         node tools/capture-previews.js --stale     only those whose repo has commits newer
 *                                                    than the picture (tools/preview-dates.json)
 *
 * The deploy workflow runs --stale before every build, so a picture never shows an old state
 * of a project for long. A page that answers with an error or renders blank is skipped, the
 * committed picture stays.
 *
 * Needs a Chrome without a window: CHROME_PATH, or the one tools/chrome.js finds.
 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const launchOptions = require('./chrome');

const PAGES = 'https://dernamenlosedaniel.github.io';
const GH = 'https://github.com/derNamenloseDaniel';
const OUT = path.join(__dirname, '..', 'public', 'images', 'previews', 'projects');
const DATES = path.join(__dirname, 'preview-dates.json');
const MAPS = `${PAGES}/random/geoguessr`;

/** The learnable maps follow the browser language unless a language was chosen. */
const mapShot = (page, lang) => ({
  url: `${MAPS}/${lang === 'de' ? 'de/' : ''}${page}`,
  wait: 1500,
  repo: 'learnable-maps',
  before: `localStorage.setItem('learn.lang', '${lang}')`,
});

// name → { url, wait: extra ms after networkidle (games/3D need render time),
//          dismiss?: text of a blocking overlay button to click first,
//          prepare?: page-side JS run before the wait (set up a worth-showing game state),
//          before?: page-side JS run before the page's own scripts,
//          repo?: entry in snapshot.json that tells when this last changed (default: name),
//          gpu?: true = 3D that looks poor without a graphics card, so --stale leaves it out,
//          local?: true = needs a local dev server, so it is SKIPPED on a full run and
//                  only captured when you pass its name explicitly }
const TARGETS = {
  'Portfolio-daniel-zaiser.de': { url: 'https://daniel-zaiser.de', wait: 2500 },
  'homestream': { url: `${PAGES}/homestream`, wait: 2000 },
  'geoguessr-hints': { url: `${PAGES}/geoguessr-hints`, wait: 6000, gpu: true },
  // The learnable maps have pictures in both languages.
  'learnable-maps-en': mapShot('learnable-phone-codes-brazil.html', 'en'),
  'learnable-maps-de': mapShot('learnable-phone-codes-brazil.html', 'de'),
  'learnable-maps-overview-en': mapShot('learnable-overview.html', 'en'),
  'learnable-maps-overview-de': mapShot('learnable-overview.html', 'de'),
  'learnable-maps-teach-en': mapShot('learnable-phone-codes-brazil.html?teach', 'en'),
  'learnable-maps-teach-de': mapShot('learnable-phone-codes-brazil.html?teach', 'de'),
  'anime-kalender-de': { url: 'https://anime-kalender.de', wait: 4000 },
  'anime-kalender-nativ': { url: `${PAGES}/anime-kalender-nativ/`, wait: 3000 },
  // Leere Karte sagt wenig: eine Ladenschild-Nummer in die Suche tippen, dann steht
  // das Dropdown offen und HCM ist auf der Karte und im Seitenpanel markiert.
  'random': {
    url: `${PAGES}/random/geoguessr/vietnam-provinces.html`,
    wait: 800,
    // Eigener Block-Scope: die Seite hat selbst ein globales const q.
    prepare: `{
      const box = document.getElementById('q');
      box.value = '0286 251 0916';
      box.dispatchEvent(new Event('input', { bubbles: true }));
    }`,
  },
  'incremental-adventure': { url: `${PAGES}/incremental-adventure`, wait: 4000 },
  'stardust-to-singularity': { url: `${PAGES}/stardust-to-singularity`, wait: 6000, gpu: true },
  'ratespiel-wer-bin-ich': { url: `${PAGES}/ratespiel-wer-bin-ich`, wait: 3000, dismiss: 'Im Browser' },
  'anime-adventure': { url: `${PAGES}/anime-adventure`, wait: 3000 },
  'cosmic-forge': { url: `${PAGES}/cosmic-forge`, wait: 8000, dismiss: 'Verstanden' },
  'endless-arena': { url: `${PAGES}/endless-arena`, wait: 6000, gpu: true },
  'revolution-idle-clone': { url: `${PAGES}/revolution-idle-clone`, wait: 4000 },
  'isekai-idle-mockups': { url: `${PAGES}/isekai-idle-mockups`, wait: 4000 },
  // Quell-Repo ist privat, die Demo läuft aus dem öffentlichen Build-Spiegel. Der
  // Live-Build startet aber bei null — ein leerer Orb sagt nichts über das Spiel. Also
  // aus dem DEV-Server (npm run dev im archmage-idle-Repo) mit einem weit gespielten
  // Stand aufnehmen und das Debug-Werkzeug ausblenden.
  'archmage-idle': {
    url: 'http://localhost:5173',
    wait: 1200,
    local: true,
    prepare: `
      window.dev.beforeReset();          // alle vier Elemente auf Mastery 12, evolviert
      window.dev.select('fire');
      const s = window.dev.state();
      s.embers = 0;                      // volles Ascheglas würde die Geister vertreiben
      s.elements.fire.orb = s.elements.fire.orbCap * 0.62;
      window.dev.tick(40, 0.05);         // Bahnen, Geister und Füllstand einschwingen lassen
      document.getElementById('debug-btn').style.display = 'none';
    `,
  },
  // Quell-Repo privat, Demo aus dem oeffentlichen Build-Spiegel. Der Live-Build startet
  // bei null — ein leerer Keller sagt nichts. Also erst ein paar Minuten vorspielen und
  // dann waehrend eines echten Kampfes aufnehmen.
  // Der Startbildschirm ist ein Formular \u2014 das verkauft nichts. Also erst ein
  // Profil anlegen und ein paar Seiten weiterbl\u00e4ttern, damit der Screenshot
  // zeigt, worum es geht: Prosa neben einer gemalten Illustration.
  'malazan-cyoa': {
    url: `${PAGES}/malazan-cyoa/`,
    wait: 9000,
    prepare: `
      const pick = (sel, text) => [...document.querySelectorAll(sel)]
        .find((x) => (x.textContent || '').includes(text));
      // Gestaffelt, weil jeder Schritt den naechsten erst einblendet: Der
      // Startbildschirm zeigt nur Profil-Slots, das Formular klappt danach auf,
      // und die Zeichen-Reihe erscheint erst mit gewaehlter Herkunft.
      const slot = pick('button', 'Neues Profil'); if (slot) slot.click();
      setTimeout(() => {
        const input = document.querySelector('input[type=text]');
        if (input) { input.value = 'Tesk'; input.dispatchEvent(new Event('input', { bubbles: true })); }
        const bg = pick('[role=radio]', 'Sappeur'); if (bg) bg.click();
        setTimeout(() => {
          const sigil = document.querySelector('.chip--sigil'); if (sigil) sigil.click();
          const start = pick('button', 'Auslegung'); if (start) start.click();
          setTimeout(() => {
            // Der Inhaltshinweis (Krieg, Massaker, Folter) erscheint erst hier,
            // nicht beim Laden — deshalb reicht das dismiss-Feld oben nicht.
            // (Und kein Backtick in diesem Kommentar: er steht selbst in einem
            // Template-String und wuerde ihn beenden.)
            const ok = pick('button', 'Verstanden'); if (ok) ok.click();
            // Drei Seiten weiter: dort steht eine Illustration neben genug Text.
            let steps = 0;
            const tick = setInterval(() => {
              const next = document.querySelector('.story__next');
              if (next) next.click();
              if (++steps >= 3) clearInterval(tick);
            }, 900);
          }, 500);
        }, 400);
      }, 500);
    `,
  },
  'incremental-adventure-rewritten': {
    url: `${PAGES}/incremental-adventure-rewritten-live`,
    wait: 26000,
    prepare: `
      // Ton hart auf null: die Aufnahme darf nichts hoerbar machen.
      (() => { const o = AudioNode.prototype.connect; AudioNode.prototype.connect = function (d, ...r) {
        if (d instanceof AudioDestinationNode) { const g = this.context.createGain(); g.gain.value = 0; o.call(this, g); return o.call(g, d, ...r); }
        return o.call(this, d, ...r); }; })();
      // Alle sichtbaren Karten auf Max kaufen, bis der Held bei den Elite-Gegnern steht.
      window.__auto = setInterval(() => {
        for (const c of document.querySelectorAll('.buy-card')) {
          if (getComputedStyle(c).display === 'none') continue;
          const b = [...c.querySelectorAll('button')].find((x) => x.textContent === 'Max');
          if (b) b.click();
        }
      }, 250);
      setTimeout(() => clearInterval(window.__auto), 24000);
    `,
  },
  // Public repos without a live demo: the GitHub repo page (dark via --force-dark-mode).
  // chrome-utilities is not captured here: its cover is built by tools/promo-covers.js
  // (a repo file list says nothing about what the extension does).
  'bubble-notifications': { url: `${GH}/bubble-notifications`, wait: 2500 },
  'best_posts': { url: `${GH}/best_posts`, wait: 2500 },
  'custom-scrollbars': { url: `${GH}/custom-scrollbars`, wait: 2500 },
  'arturs-webseite': { url: `${GH}/arturs-webseite`, wait: 2500 },
  'ng-whatsapp-clone': { url: `${GH}/ng-whatsapp-clone`, wait: 2500 },
  'angular-clicker': { url: `${GH}/angular-clicker`, wait: 2500 },
  'incremental_adventure__dirty': { url: `${GH}/incremental_adventure__dirty`, wait: 2500 },
  'incremental_adventure': { url: `${GH}/incremental_adventure`, wait: 2500 },
  'multiplayer-games': { url: `${GH}/multiplayer-games`, wait: 2500 },
  'QuizCheater': { url: `${GH}/QuizCheater`, wait: 2500 },
  'ng-cyberpunk-minigame': { url: `${GH}/ng-cyberpunk-minigame`, wait: 2500 },
};

// Clicks the first button-ish element whose text contains `match`; falls back to a click
// in the lower-center of the page (works for full-width dialog buttons like cosmic-forge's).
const dismissOverlay = async (page, match) => {
  const clicked = await page.evaluate((m) => {
    const btn = [...document.querySelectorAll('button, .btn, [role="button"]')].find((b) =>
      b.textContent.toLowerCase().includes(m.toLowerCase()),
    );
    if (btn) btn.click();
    return !!btn;
  }, match);
  if (!clicked) await page.mouse.click(600, 318);
};

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

(async () => {
  const args = process.argv.slice(2);
  const onlyStale = args.includes('--stale');
  const only = args.filter((a) => !a.startsWith('--'));
  const dates = readJson(DATES);
  const { repos } = readJson(path.join(__dirname, '..', 'src', 'app', 'data', 'snapshot.json'));
  const isStale = (name, repo) => !dates[name] || Date.parse(repos[repo]?.last ?? 0) > Date.parse(dates[name]);
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch(launchOptions(['--force-dark-mode', '--enable-unsafe-swiftshader']));

  for (const [name, { url, wait, dismiss, prepare, before, gpu, local, repo = name }] of Object.entries(TARGETS)) {
    if (only.length && !only.includes(name)) continue;
    if (onlyStale && (local || gpu || !isStale(name, repo))) continue;
    if (!only.length && local) {
      console.log(`SKIP ${name} (braucht den lokalen Dev-Server — gezielt aufrufen)`);
      continue;
    }
    const page = await browser.newPage();
    try {
      // CSS viewport 1200x630 (desktop layout), bitmap 800x420 via dsf 2/3.
      await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 2 / 3 });
      await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
      if (before) await page.evaluateOnNewDocument(before);
      const response = await page.goto(url, { waitUntil: 'networkidle2', timeout: 45000 });
      if (!response?.ok()) throw new Error(`answered ${response?.status()}`);
      if (dismiss) {
        await new Promise((r) => setTimeout(r, 3000));
        await dismissOverlay(page, dismiss);
      }
      if (prepare) await page.evaluate(prepare);
      await new Promise((r) => setTimeout(r, wait));
      const image = await page.screenshot({ type: 'webp', quality: 82 });
      if (image.length < 4000) throw new Error('the page rendered blank');
      fs.writeFileSync(path.join(OUT, `${name}.webp`), image);
      dates[name] = new Date().toISOString();
      console.log(`OK  ${name} (${Math.round(image.length / 1024)} KB)`);
    } catch (e) {
      console.log(`FAIL ${name}: ${e.message}`);
    } finally {
      await page.close();
    }
  }
  await browser.close();
  fs.writeFileSync(DATES, `${JSON.stringify(Object.fromEntries(Object.entries(dates).sort()), null, 2)}\n`);
})();
