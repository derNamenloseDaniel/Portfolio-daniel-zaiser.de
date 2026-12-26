/**
 * Takes the numbers this site shows from GitHub and from the live learnable maps, and writes
 * them into src/app/data/ as a snapshot.
 *
 * Why, when the browser fetches live data anyway: GitHub allows a visitor 60 anonymous
 * requests per hour. With a fresh snapshot the browser only asks for what changed since, and
 * when a request fails the page still shows numbers that are at most a day old, with their
 * date. .github/workflows/deploy.yml runs this before every build, once a day at least.
 *
 * Usage:  node tools/snapshot.mjs            refresh both snapshots
 *         node tools/snapshot.mjs --shapes   also redraw the world map (src/app/data/world.json)
 *
 * Needs git and Node 22.18+ (runs stats-core.ts directly). No login. GITHUB_TOKEN is used for
 * the one API request when it is set. Author names are only counted, never written anywhere.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  MAPS_SITE, SPLITS, dayKey, effortHours, isBot, readCatalog, readLiteral, readReleases,
} from '../src/app/core/stats-core.ts';

const OWNER = 'derNamenloseDaniel';
const DATA = path.join(import.meta.dirname, '..', 'src', 'app', 'data');
/** Releases whose text is kept; of older ones only the kinds are needed for the chart. */
const RELEASES_WITH_TEXT = 6;

const temp = mkdtempSync(path.join(tmpdir(), 'portfolio-snapshot-'));
const git = (dir, ...args) =>
  execFileSync('git', dir ? ['-C', dir, ...args] : args, {
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  }).trim();

const get = async (url, headers = {}) => {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'portfolio-build', ...headers },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
};

/** Commit list only (no files), so even a repo of a gigabyte takes seconds. */
const clone = (name, filter) => {
  const dir = path.join(temp, name);
  git(null, 'clone', '--quiet', '--bare', '--single-branch', `--filter=${filter}`, `https://github.com/${OWNER}/${name}.git`, dir);
  return dir;
};

const log = (dir, ...paths) =>
  git(dir, 'log', '--format=%cI%x09%aI%x09%an%x09%H%x09%s', ...(paths.length ? ['--', ...paths] : []))
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [committed, authored, author, sha, ...message] = line.split('\t');
      return { committed, authored, bot: isBot(author), sha, message: message.join(' ') };
    });

const byTime = (dates) => [...dates].sort((a, b) => Date.parse(a) - Date.parse(b));

const summary = (commits, language, pushed) => ({
  commits: commits.length,
  hand: commits.filter((c) => !c.bot).length,
  started: dayKey(byTime(commits.map((c) => c.authored))[0]).slice(0, 7),
  /** Moment of the newest commit; the browser asks for commits after it. */
  last: new Date(byTime(commits.map((c) => c.committed)).at(-1)).toISOString(),
  /** Last push, as the API gives it: unchanged means nothing new to ask for. */
  pushed,
  language,
});

const repoStats = async () => {
  const token = process.env.GITHUB_TOKEN;
  const list = await (
    await get(`https://api.github.com/users/${OWNER}/repos?per_page=100`, token ? { Authorization: `Bearer ${token}` } : {})
  ).json();
  const repos = {};
  for (const r of list.filter((r) => !r.fork && r.size > 0).sort((a, b) => a.name.localeCompare(b.name))) {
    const split = SPLITS.find((s) => s.repo === r.name);
    const dir = clone(r.name, split ? 'blob:none' : 'tree:0');
    const all = log(dir);
    if (split) {
      const part = log(dir, split.path);
      const shas = new Set(part.map((c) => c.sha));
      repos[split.name] = {
        ...summary(part, r.language, r.pushed_at),
        hours: effortHours(part.map((c) => c.authored)),
      };
      repos[r.name] = { ...summary(all.filter((c) => !shas.has(c.sha)), r.language, r.pushed_at), last: summary(all).last };
    } else {
      repos[r.name] = summary(all, r.language, r.pushed_at);
    }
    console.log(`  ${r.name}: ${all.length} commits`);
  }
  return repos;
};

/** Small facts used in project texts, e.g. {animeTitles}. Each one may fail on its own. */
const facts = async (previous) => {
  const sources = {
    animeTitles: async () => (await (await get('https://anime-kalender.de/data/meta.json')).json()).titleCount,
    chromeVersion: async () =>
      (await (await get(`https://raw.githubusercontent.com/${OWNER}/chrome-utilities/HEAD/manifest.json`)).json()).version,
  };
  const out = {};
  for (const [name, load] of Object.entries(sources)) {
    try {
      out[name] = await load();
    } catch (e) {
      console.warn(`  ${name}: ${e.message}, keeping ${previous[name]}`);
    }
    out[name] ??= previous[name];
  }
  return out;
};

const mapStats = async () => {
  const { repo, path: folder } = SPLITS.find((s) => s.name === 'learnable-maps');
  const load = async (lang, file) => (await get(`${MAPS_SITE}${lang === 'de' ? 'de/' : ''}learn/${file}`)).text();
  const catalog = {};
  const releases = {};
  for (const lang of ['en', 'de']) {
    catalog[lang] = readCatalog(await load(lang, 'catalog.js'));
    releases[lang] = readReleases(await load(lang, 'version.js')).map((r, i) =>
      i < RELEASES_WITH_TEXT ? r : { ...r, items: r.items.map(({ kind }) => ({ kind })) },
    );
  }

  const dir = path.join(temp, repo);
  const commits = log(dir, folder);
  const commitDays = {};
  for (const c of commits) {
    const day = dayKey(c.authored);
    commitDays[day] = (commitDays[day] ?? 0) + 1;
  }

  // The day a page appeared is the day its map went online.
  const added = {};
  let day = '';
  for (const line of git(dir, 'log', '--reverse', '--no-renames', '--diff-filter=A', '--name-only', '--format=@%aI', '--', folder).split('\n')) {
    if (line.startsWith('@')) day = dayKey(line.slice(1));
    else if (line) added[path.posix.basename(line)] ??= day;
  }
  const mapDays = Object.fromEntries(catalog.en.maps.map((m) => [m.key, added[m.page] ?? dayKey(Date.now())]));

  const world = readLiteral(await load('en', 'data/world.js'), 'window.LEARN_DATA =');
  const countries = Object.values(world.layers.country.items);
  return {
    catalog,
    releases,
    commitDays: Object.fromEntries(Object.entries(commitDays).sort()),
    mapDays,
    /** Countries that are fully in Street View, i.e. that can come up in the game. */
    streetView: countries.filter((c) => c.sv === 2).map((c) => c.a).sort(),
    testFiles: git(dir, 'ls-tree', '--name-only', 'HEAD', 'tests/').split('\n').filter((f) => f.endsWith('_test.js')).length,
    lastCommit: {
      at: commits[0].authored,
      message: commits[0].message,
      url: `https://github.com/${OWNER}/${repo}/commit/${commits[0].sha}`,
    },
  };
};

// ===== World map: outlines from the live site (Natural Earth, public domain), simplified =====
const simplify = (points, tolerance) => {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let far = 0;
  let index = 0;
  points.forEach((p, i) => {
    const d = length
      ? Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / length
      : Math.hypot(p[0] - a[0], p[1] - a[1]);
    if (d > far) [far, index] = [d, i];
  });
  if (far <= tolerance) return [a, b];
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
};

const area = (ring) =>
  Math.abs(ring.reduce((sum, p, i) => {
    const q = ring[(i + 1) % ring.length];
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0)) / 2;

const worldShapes = async () => {
  const atlas = readLiteral(await (await get(`${MAPS_SITE}learn/atlas-data.js`)).text(), 'window.LEARN_ATLAS=');
  const shapes = {};
  for (const [iso, [d]] of Object.entries(atlas.items)) {
    const rings = d.split(/(?=M)/).map((ring) => ring.match(/-?[\d.]+,-?[\d.]+/g).map((p) => p.split(',').map(Number)));
    const largest = Math.max(...rings.map(area));
    shapes[iso] = rings
      .filter((ring) => area(ring) > 14 || area(ring) === largest)
      .map((ring) => {
        const simple = simplify(ring, 1.4);
        // Whole numbers, each point relative to the one before: half the size of absolute ones.
        const points = (simple.length > 2 ? simple : ring).map((p) => p.map(Math.round));
        const steps = points.slice(1).map((p, i) => `${p[0] - points[i][0]} ${p[1] - points[i][1]}`).filter((q) => q !== '0 0');
        return steps.length ? `M${points[0].join(' ')}l${steps.join(' ')}z` : '';
      })
      .join('');
    // Smaller than one unit (Tuvalu): nothing to see at this size.
    if (!shapes[iso]) delete shapes[iso];
  }
  return shapes;
};

const file = (name) => path.join(DATA, name);
const write = (name, value) => {
  const json = JSON.stringify(value);
  writeFileSync(file(name), `${json}\n`);
  console.log(`${name}: ${Math.round(json.length / 1024)} KB`);
};

try {
  let previous = {};
  try {
    previous = JSON.parse(readFileSync(file('snapshot.json'), 'utf8')).facts;
  } catch { /* first run */ }
  const takenAt = new Date().toISOString();
  const snapshot = { takenAt, repos: await repoStats(), facts: await facts(previous) };
  const maps = { takenAt, ...(await mapStats()) };
  // Written only when everything worked: half a snapshot would mix two dates.
  write('snapshot.json', snapshot);
  write('learn-maps.json', maps);
  if (process.argv.includes('--shapes')) write('world.json', await worldShapes());
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 5 });
}
