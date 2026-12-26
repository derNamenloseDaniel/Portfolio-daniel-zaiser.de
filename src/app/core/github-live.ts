import { Injectable, computed, signal } from '@angular/core';
import raw from '../data/snapshot.json';
import { Commit, SPLITS, isBot } from './stats-core';

export interface RepoStats {
  /** All commits, and those made by hand (see isBot). */
  commits: number;
  hand: number;
  /** YYYY-MM of the first commit. */
  started: string;
  /** Moment of the newest commit. */
  last: string;
  /** Moment of the last push. */
  pushed: string;
  language: string | null;
  /** Commits made after the snapshot, newest first (at most 100). Only from live data. */
  fresh?: Commit[];
  /** Hours estimated from the commit times; only for parts of a repo (SPLITS). */
  hours?: number;
}

type Stats = Record<string, RepoStats>;

/** Taken by tools/snapshot.mjs before every build. */
export const SNAPSHOT = raw as {
  takenAt: string;
  repos: Stats;
  facts: { animeTitles: number; chromeVersion: string };
};

const OWNER = 'derNamenloseDaniel';
const API = 'https://api.github.com';
const CACHE_KEY = 'dz-github-v2';
const FAILED_KEY = 'dz-github-failed';
/** 60 requests per hour are free; a refresh needs one, plus one to three per repo with new commits. */
const FRESH_MS = 20 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000;
const MAX_REPOS = 12;

interface Cache {
  /** The snapshot these numbers build on; a new deployment starts over. */
  base: string;
  fetchedAt: number;
  stats: Stats;
}

interface ApiCommit {
  html_url: string;
  commit: { message: string; author: { name: string; date: string } };
}

/**
 * Repo numbers, live from the public GitHub API on top of the snapshot of the last build.
 * One request tells which repos were pushed to since then; only those are asked for their new
 * commits. If anything fails, the last known numbers stay, and `state` says so.
 */
@Injectable({ providedIn: 'root' })
export class GithubLive {
  readonly stats = signal<Stats>(SNAPSHOT.repos);
  readonly state = signal<'loading' | 'live' | 'snapshot'>('loading');
  /** Moment the numbers shown are from. */
  readonly asOf = signal(SNAPSHOT.takenAt);

  /** Public repos by last commit, newest first; a part of a repo stands for the whole. */
  readonly recent = computed(() =>
    Object.entries(this.stats())
      .filter(([name]) => !SPLITS.some((s) => s.repo === name))
      .sort(([, a], [, b]) => Date.parse(b.last) - Date.parse(a.last))
      .map(([name, s]) => ({ name, last: s.last })),
  );

  private started = false;

  /** Starts the live refresh; safe to call from every page. */
  ensure(): void {
    if (this.started) {
      return;
    }
    this.started = true;

    const cache = read<Cache>(CACHE_KEY);
    if (cache?.base === SNAPSHOT.takenAt) {
      this.stats.set({ ...SNAPSHOT.repos, ...cache.stats });
      this.asOf.set(new Date(cache.fetchedAt).toISOString());
      if (Date.now() - cache.fetchedAt < FRESH_MS) {
        this.state.set('live');
        return;
      }
    }
    // After a failure (usually the request limit) asking again at once would only fail again.
    if (Date.now() - (read<number>(FAILED_KEY) ?? 0) < RETRY_MS) {
      this.state.set('snapshot');
      return;
    }
    void this.refresh();
  }

  private async refresh(): Promise<void> {
    try {
      const list = (await (await this.get(`/users/${OWNER}/repos?per_page=100`)).json()) as {
        name: string;
        language: string | null;
        pushed_at: string;
      }[];
      const next: Stats = { ...SNAPSHOT.repos };
      const changed = list
        .filter((r) => next[r.name] && r.pushed_at !== next[r.name].pushed)
        .sort((a, b) => Date.parse(b.pushed_at) - Date.parse(a.pushed_at))
        .slice(0, MAX_REPOS);

      await Promise.all(
        changed.map(async (r) => {
          const base = SNAPSHOT.repos[r.name];
          const live = { pushed: r.pushed_at, language: r.language ?? base.language };
          const all = await this.commitsSince(r.name, base.last);
          const split = SPLITS.find((s) => s.repo === r.name);
          if (split && all.count) {
            const part = await this.commitsSince(r.name, base.last, split.path);
            next[split.name] = add(SNAPSHOT.repos[split.name], part, live);
            all.count -= part.count;
            all.hand -= part.hand;
          }
          next[r.name] = add(base, all, live);
        }),
      );
      this.stats.set(next);
      this.asOf.set(new Date().toISOString());
      this.state.set('live');
      write(CACHE_KEY, { base: SNAPSHOT.takenAt, fetchedAt: Date.now(), stats: next } satisfies Cache);
    } catch {
      this.state.set('snapshot');
      write(FAILED_KEY, Date.now());
    }
  }

  /** New commits after `last`: how many there are, and the newest 100 of them. */
  private async commitsSince(repo: string, last: string, path?: string) {
    const since = new Date(Date.parse(last) + 1000).toISOString();
    const query = `/repos/${OWNER}/${repo}/commits?since=${since}${path ? `&path=${path}` : ''}`;
    const res = await this.get(`${query}&per_page=100`);
    const commits = (await res.json()) as ApiCommit[];
    let count = commits.length;
    if (res.headers.get('link')?.includes('rel="last"')) {
      const pages = (await this.get(`${query}&per_page=1`)).headers.get('link');
      count = Number(/[?&]page=(\d+)[^>]*>;\s*rel="last"/.exec(pages ?? '')?.[1] ?? count);
    }
    const byHand = commits.filter((c) => !isBot(c.commit.author.name)).length;
    return {
      count,
      // With more than 100 new ones, the share of the newest 100 stands for all of them.
      hand: count && Math.round((byHand / commits.length) * count),
      commits: commits.map(
        (c): Commit => ({ at: c.commit.author.date, message: c.commit.message.split('\n')[0], url: c.html_url }),
      ),
    };
  }

  private async get(path: string): Promise<Response> {
    const res = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
      throw new Error(`GitHub: ${res.status}`);
    }
    return res;
  }
}

function add(
  base: RepoStats,
  extra: { count: number; hand: number; commits: Commit[] },
  live: Pick<RepoStats, 'pushed' | 'language'>,
): RepoStats {
  return {
    ...base,
    ...live,
    commits: base.commits + extra.count,
    hand: base.hand + extra.hand,
    last: extra.commits[0]?.at ?? base.last,
    fresh: extra.commits,
  };
}

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the next visit simply asks again.
  }
}
