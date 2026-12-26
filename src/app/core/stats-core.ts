/**
 * Pure functions behind every number on this site: reading the data files of the learnable
 * maps, telling hand-made commits from bot commits, sorting events into time buckets.
 *
 * Used twice, so both can never disagree: by the browser (live data) and by
 * tools/snapshot.mjs (the snapshot built into every deployment). Node runs this file directly
 * and only strips the types, so: no imports, no enums, no parameter properties.
 */

/** A part of a repo that has its own project entry. Its commits are not counted for the repo. */
export const SPLITS = [{ name: 'learnable-maps', repo: 'random', path: 'geoguessr' }];

export const MAPS_SITE = 'https://dernamenlosedaniel.github.io/random/geoguessr/';

export type DataLang = 'en' | 'de';
export type ChangeKind = 'new' | 'better' | 'fixed';
export const CHANGE_KINDS: ChangeKind[] = ['new', 'better', 'fixed'];

export interface LearnCategory {
  id: string;
  title: string;
  what: string;
}

export interface LearnMap {
  key: string;
  cat: string;
  topic: string;
  country: string;
  /** Missing for maps about the whole world. */
  iso?: string;
  page: string;
  /** One entry per quiz on the map: its level, 1 (beginner) to 4 (pro). */
  levels: number[];
}

export interface LearnCatalog {
  categories: LearnCategory[];
  maps: LearnMap[];
}

export interface LearnRelease {
  v: string;
  at: string;
  /** The snapshot leaves out the text of older releases. */
  items: { kind: ChangeKind; text?: string }[];
}

export interface Commit {
  at: string;
  message: string;
  url: string;
}

// ===== Reading data out of a script, without running it =====

/**
 * The live site keeps its data in scripts (`window.X = {…}`). This reads the object literal
 * after `marker` as data. Nothing gets executed; values that are not plain data are skipped.
 */
export function readLiteral(source: string, marker: string): unknown {
  const at = source.indexOf(marker);
  if (at < 0) {
    throw new Error(`"${marker}" not found`);
  }
  let i = at + marker.length;

  const space = () => {
    for (;;) {
      if (/\s/.test(source[i] ?? '')) {
        i++;
      } else if (source.startsWith('/*', i)) {
        const end = source.indexOf('*/', i + 2);
        i = end < 0 ? source.length : end + 2;
      } else if (source.startsWith('//', i)) {
        const end = source.indexOf('\n', i);
        i = end < 0 ? source.length : end + 1;
      } else {
        return;
      }
    }
  };

  const text = (): string => {
    const quote = source[i++];
    let out = '';
    while (i < source.length && source[i] !== quote) {
      if (source[i] !== '\\') {
        out += source[i++];
        continue;
      }
      const c = source[i + 1];
      i += 2;
      if (c === 'u') {
        const wide = source[i] === '{';
        const end = wide ? source.indexOf('}', i) : i + 4;
        out += String.fromCodePoint(parseInt(source.slice(wide ? i + 1 : i, end), 16));
        i = wide ? end + 1 : end;
      } else {
        out += c === 'n' ? '\n' : c === 't' ? '\t' : c;
      }
    }
    i++;
    return out;
  };

  /** Something that is not plain data (a function, a variable): jump to the next , ] or }. */
  const skip = (): undefined => {
    let depth = 0;
    while (i < source.length) {
      const c = source[i];
      if (/["'`]/.test(c)) {
        text();
        continue;
      }
      if (depth === 0 && /[,\]}]/.test(c)) {
        return undefined;
      }
      depth += /[([{]/.test(c) ? 1 : /[)\]}]/.test(c) ? -1 : 0;
      i++;
    }
    return undefined;
  };

  const list = (close: string, item: () => void) => {
    i++;
    for (;;) {
      space();
      if (i >= source.length) {
        throw new Error('unexpected end of data');
      }
      if (source[i] === close) {
        i++;
        return;
      }
      if (source[i] === ',') {
        i++;
        continue;
      }
      const before = i;
      item();
      if (i === before) {
        throw new Error(`cannot read "${source.slice(i, i + 20)}"`);
      }
    }
  };

  const value = (): unknown => {
    space();
    const c = source[i];
    if (c === '{') {
      const out: Record<string, unknown> = {};
      list('}', () => {
        let key: string;
        if (/["'`]/.test(source[i])) {
          key = text();
        } else {
          key = /^[\w$.]+/.exec(source.slice(i, i + 80))?.[0] ?? '';
          i += key.length;
        }
        space();
        if (source[i] !== ':') {
          skip();
          return;
        }
        i++;
        out[key] = value();
      });
      return out;
    }
    if (c === '[') {
      const out: unknown[] = [];
      list(']', () => out.push(value()));
      return out;
    }
    if (c === '"' || c === "'" || (c === '`' && !source.slice(i, source.indexOf('`', i + 1)).includes('${'))) {
      return text();
    }
    const word = /^(true|false|null|-?[\d.]+(e[+-]?\d+)?)(?=[\s,\]}/;]|$)/i.exec(source.slice(i, i + 40))?.[0];
    if (word === undefined) {
      return skip();
    }
    i += word.length;
    return word === 'true' ? true : word === 'false' ? false : word === 'null' ? null : Number(word);
  };

  return value();
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const rows = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object') : [];

/** learn/catalog.js of the live site. Throws when the file no longer looks as expected. */
export function readCatalog(source: string): LearnCatalog {
  const raw = readLiteral(source, 'window.LEARN_CATALOG =') as Record<string, unknown>;
  const maps = rows(raw['maps'])
    .filter((m) => m['key'] && m['page'])
    .map((m) => ({
      key: str(m['key']),
      cat: str(m['cat']),
      topic: str(m['topic']),
      country: str(m['country']),
      ...(m['iso'] ? { iso: str(m['iso']) } : {}),
      page: str(m['page']),
      levels: rows(m['modes']).map((q) => Number(q['lv']) || 1),
    }));
  const categories = rows(raw['categories']).map((c) => ({
    id: str(c['id']),
    title: str(c['title']),
    what: str(c['what']),
  }));
  if (!maps.length || !categories.length) {
    throw new Error('catalog without maps');
  }
  return { categories, maps };
}

/** learn/version.js of the live site, newest release first. */
export function readReleases(source: string): LearnRelease[] {
  const releases = rows(readLiteral(source, 'NOTES ='))
    .map((n) => ({
      v: str(n['v']),
      at: str(n['at']),
      items: (Array.isArray(n['list']) ? n['list'] : [])
        .filter((q): q is [ChangeKind, string] => Array.isArray(q) && CHANGE_KINDS.includes(q[0]))
        .map(([kind, text]) => ({ kind, text: plain(text) })),
    }))
    .filter((n) => n.v && !isNaN(Date.parse(n.at)))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  if (!releases.length) {
    throw new Error('no releases');
  }
  return releases;
}

/** The notes may contain markup; only their text is shown. */
const plain = (html: string) =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');

// ===== Commits =====

/** Bots commit data and version bumps. An AI agent working on my behalf counts as by hand. */
export const isBot = (author: string) => author !== 'claude[bot]' && /\[bot\]$|-(bot|zug)$/i.test(author);

/**
 * Hours behind a series of commits: the time between commits of one sitting, plus half an
 * hour for the work before the first commit of each sitting. A break of two hours ends it.
 */
export function effortHours(dates: string[]): number {
  const HOUR = 36e5;
  const times = dates.map((d) => Date.parse(d)).sort((a, b) => a - b);
  let sum = 0;
  times.forEach((t, i) => {
    const gap = i ? t - times[i - 1] : Infinity;
    sum += gap <= 2 * HOUR ? gap : HOUR / 2;
  });
  return Math.round(sum / HOUR);
}

// ===== Time =====

const DAY = 864e5;
const berlinDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** "2026-12-26": the calendar day in Germany, no matter which offset the source uses. */
export const dayKey = (at: string | number | Date) => berlinDay.format(new Date(at));

export type BucketUnit = 'day' | 'week' | 'month' | 'year';

export interface Bucket {
  /** First day, as a day key. */
  start: string;
  /** Maps online at the end of this bucket. */
  maps: number;
  commits: number;
  new: number;
  better: number;
  fixed: number;
}

export interface Timeline {
  unit: BucketUnit;
  buckets: Bucket[];
}

const utc = (key: string) => Date.parse(`${key}T00:00:00Z`);
const toKey = (t: number) => new Date(t).toISOString().slice(0, 10);

/** The day a bucket starts on; weeks start on Monday. */
function bucketStart(key: string, unit: BucketUnit): string {
  if (unit === 'year') {
    return `${key.slice(0, 4)}-01-01`;
  }
  if (unit === 'month') {
    return `${key.slice(0, 7)}-01`;
  }
  const t = utc(key);
  return unit === 'day' ? key : toKey(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY);
}

function nextBucket(key: string, unit: BucketUnit): string {
  const d = new Date(utc(key));
  if (unit === 'year') {
    d.setUTCFullYear(d.getUTCFullYear() + 1);
  } else if (unit === 'month') {
    d.setUTCMonth(d.getUTCMonth() + 1);
  } else {
    d.setUTCDate(d.getUTCDate() + (unit === 'day' ? 1 : 7));
  }
  return toKey(d.getTime());
}

/** Days first, then weeks, months and years: the chart stays readable however old the project gets. */
export function bucketUnit(days: number): BucketUnit {
  return days <= 45 ? 'day' : days <= 300 ? 'week' : days <= 1800 ? 'month' : 'year';
}

export function buildTimeline(input: {
  /** Day key per map: when it went online. */
  mapDays: string[];
  commitDays: Record<string, number>;
  releases: LearnRelease[];
  today: string;
}): Timeline {
  const releaseDays = input.releases.map((r) => dayKey(r.at));
  const days = [...input.mapDays, ...Object.keys(input.commitDays), ...releaseDays, input.today].sort();
  const first = days[0];
  const last = days[days.length - 1];
  const unit = bucketUnit((utc(last) - utc(first)) / DAY + 1);

  const byStart = new Map<string, Bucket>();
  for (let k = bucketStart(first, unit); k <= last; k = nextBucket(k, unit)) {
    byStart.set(k, { start: k, maps: 0, commits: 0, new: 0, better: 0, fixed: 0 });
  }
  const at = (key: string) => byStart.get(bucketStart(key, unit))!;
  for (const day of input.mapDays) {
    at(day).maps++;
  }
  for (const [day, n] of Object.entries(input.commitDays)) {
    at(day).commits += n;
  }
  input.releases.forEach((r, i) => {
    for (const item of r.items) {
      at(releaseDays[i])[item.kind]++;
    }
  });
  const buckets = [...byStart.values()];
  let online = 0;
  for (const b of buckets) {
    online += b.maps;
    b.maps = online;
  }
  return { unit, buckets };
}

/** Clean axis values from 0 to at least `max`, in at most `count` steps. */
export function niceTicks(max: number, count = 3): number[] {
  const top = Math.max(1, max);
  const power = 10 ** Math.floor(Math.log10(top / count));
  const step = Math.max(1, [1, 2, 5, 10].map((f) => f * power).find((s) => s * count >= top) ?? top);
  const ticks = [0];
  while (ticks[ticks.length - 1] < top) {
    ticks.push(ticks[ticks.length - 1] + step);
  }
  return ticks;
}
