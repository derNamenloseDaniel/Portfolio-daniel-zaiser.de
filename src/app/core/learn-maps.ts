import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import raw from '../data/learn-maps.json';
import { GithubLive } from './github-live';
import { I18n } from './i18n';
import {
  Commit, DataLang, LearnCatalog, LearnMap, LearnRelease, MAPS_SITE, buildTimeline, dayKey, readCatalog, readReleases,
} from './stats-core';

/** Taken by tools/snapshot.mjs before every build. */
export const MAPS_SNAPSHOT = raw as unknown as {
  takenAt: string;
  catalog: Record<DataLang, LearnCatalog>;
  releases: Record<DataLang, LearnRelease[]>;
  commitDays: Record<string, number>;
  mapDays: Record<string, string>;
  streetView: string[];
  testFiles: number;
  lastCommit: Commit;
};

/**
 * Everything the site shows about the learnable maps. Maps, versions and patch notes come
 * straight from the data files of the live site (GitHub Pages, no request limit), commits from
 * GithubLive. The snapshot of the last build is shown until they arrive, or if they do not.
 */
@Injectable({ providedIn: 'root' })
export class LearnMaps {
  private readonly i18n = inject(I18n);
  private readonly github = inject(GithubLive);

  /** Name of its entry in data/projects.ts. */
  readonly project = 'learnable-maps';

  private readonly loaded = signal<Partial<Record<DataLang, { catalog: LearnCatalog; releases: LearnRelease[] }>>>({});
  private readonly failed = signal(false);
  private readonly wanted = signal(false);
  private readonly current = computed(() => this.loaded()[this.i18n.lang()]);

  readonly catalog = computed(() => this.current()?.catalog ?? MAPS_SNAPSHOT.catalog[this.i18n.lang()]);
  readonly releases = computed(() => this.current()?.releases ?? MAPS_SNAPSHOT.releases[this.i18n.lang()]);

  /** "live" only when both sources answered. */
  readonly state = computed<'loading' | 'live' | 'snapshot'>(() => {
    const github = this.github.state();
    const site = this.current() ? 'live' : this.failed() ? 'snapshot' : 'loading';
    return github === 'snapshot' || site === 'snapshot' ? 'snapshot' : github === site ? site : 'loading';
  });
  /** Per source that did not answer: the moment its numbers are from. */
  readonly asOf = computed(() => ({
    site: this.failed() && !this.current() ? MAPS_SNAPSHOT.takenAt : null,
    github: this.github.state() === 'snapshot' ? this.github.asOf() : null,
  }));

  readonly version = computed(() => this.releases()[0].v);
  readonly updatedAt = computed(() => this.releases()[0].at);
  readonly mapCount = computed(() => this.catalog().maps.length);
  readonly quizCount = computed(() => this.catalog().maps.reduce((n, m) => n + m.levels.length, 0));
  readonly worldMaps = computed(() => this.catalog().maps.filter((m) => !m.iso));

  /** Country code → its maps. */
  readonly byCountry = computed(() => {
    const out = new Map<string, LearnMap[]>();
    for (const m of this.catalog().maps) {
      if (m.iso) {
        out.set(m.iso, [...(out.get(m.iso) ?? []), m]);
      }
    }
    return out;
  });
  readonly countryCount = computed(() => this.byCountry().size);

  readonly byCategory = computed(() =>
    this.catalog()
      .categories.map((c) => ({ ...c, count: this.catalog().maps.filter((m) => m.cat === c.id).length }))
      .filter((c) => c.count)
      .sort((a, b) => b.count - a.count),
  );

  private readonly repo = computed(() => this.github.stats()['learnable-maps']);
  readonly commits = computed(() => this.repo().commits);
  readonly lastCommit = computed(() => this.repo().fresh?.[0] ?? MAPS_SNAPSHOT.lastCommit);

  readonly timeline = computed(() => {
    const commitDays = { ...MAPS_SNAPSHOT.commitDays };
    for (const c of this.repo().fresh ?? []) {
      const day = dayKey(c.at);
      commitDays[day] = (commitDays[day] ?? 0) + 1;
    }
    // A map newer than the snapshot has no known day yet; it counts for the latest release.
    const newest = dayKey(this.updatedAt());
    return buildTimeline({
      mapDays: this.catalog().maps.map((m) => MAPS_SNAPSHOT.mapDays[m.key] ?? newest),
      commitDays,
      releases: this.releases(),
      today: dayKey(Date.now()),
    });
  });

  constructor() {
    effect(() => {
      const lang = this.i18n.lang();
      if (this.wanted() && !untracked(this.loaded)[lang]) {
        void this.load(lang);
      }
    });
  }

  /** Starts loading; safe to call from every page that shows these numbers. */
  ensure(): void {
    this.github.ensure();
    this.wanted.set(true);
  }

  /** Address of a page on the live site, in the language of this page. */
  url(page = 'learnable-overview.html'): string {
    return this.base(this.i18n.lang()) + page;
  }

  private base(lang: DataLang): string {
    return lang === 'de' ? `${MAPS_SITE}de/` : MAPS_SITE;
  }

  private async load(lang: DataLang): Promise<void> {
    this.failed.set(false);
    const file = async (name: string) => {
      const res = await fetch(`${this.base(lang)}learn/${name}`, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) {
        throw new Error(`${name}: ${res.status}`);
      }
      return res.text();
    };
    try {
      const [catalog, releases] = await Promise.all([file('catalog.js'), file('version.js')]);
      const data = { catalog: readCatalog(catalog), releases: readReleases(releases) };
      this.loaded.update((all) => ({ ...all, [lang]: data }));
    } catch {
      this.failed.set(true);
    }
  }
}
