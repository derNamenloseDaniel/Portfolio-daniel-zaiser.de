import { Injectable, VERSION, computed, inject, signal } from '@angular/core';
import { GithubLive, SNAPSHOT } from './github-live';
import { I18n, LText } from './i18n';
import { LearnMaps, MAPS_SNAPSHOT } from './learn-maps';

const ANIME_META = 'https://anime-kalender.de/data/meta.json';
const CHROME_MANIFEST = 'https://raw.githubusercontent.com/derNamenloseDaniel/chrome-utilities/HEAD/manifest.json';

type Fetched = (typeof SNAPSHOT)['facts'];

/**
 * Numbers inside texts. A text says {maps} or {animeTitles} instead of a typed number, and
 * `fill` puts in the current value. That way no description can go stale.
 */
@Injectable({ providedIn: 'root' })
export class Facts {
  private readonly i18n = inject(I18n);
  private readonly github = inject(GithubLive);
  private readonly maps = inject(LearnMaps);
  private readonly fetched = signal<Fetched>(SNAPSHOT.facts);
  private started = false;

  readonly values = computed<Record<string, string>>(() => {
    const n = (value: number) => value.toLocaleString(this.i18n.locale());
    const atLeast = (value: number, step: number) => `${n(Math.floor(value / step) * step)}+`;
    return {
      angular: VERSION.major,
      maps: n(this.maps.mapCount()),
      countries: n(this.maps.countryCount()),
      quizzes: n(this.maps.quizCount()),
      mapsVersion: this.maps.version(),
      testFiles: n(MAPS_SNAPSHOT.testFiles),
      animeTitles: atLeast(this.fetched().animeTitles, 100),
      chromeVersion: this.fetched().chromeVersion,
      incrementalCommits: atLeast(this.github.stats()['incremental-adventure'].hand, 10),
    };
  });

  /** Starts all live data, including the few facts that only their own sites know. */
  ensure(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    this.maps.ensure();
    void this.load(ANIME_META, (d) => (typeof d['titleCount'] === 'number' ? { animeTitles: d['titleCount'] } : {}));
    void this.load(CHROME_MANIFEST, (d) => (typeof d['version'] === 'string' ? { chromeVersion: d['version'] } : {}));
  }

  fill(text: string): string {
    return text.replace(/\{(\w+)\}/g, (all, name: string) => this.values()[name] ?? all);
  }

  /** Like I18n.pick, with the numbers filled in. */
  pick(text: LText): string {
    return this.fill(this.i18n.pick(text));
  }

  /** Like I18n.t, with the numbers filled in. */
  t(key: string): string {
    return this.fill(this.i18n.t(key));
  }

  private async load(url: string, read: (data: Record<string, unknown>) => Partial<Fetched>): Promise<void> {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (res.ok) {
        const facts = read(await res.json());
        this.fetched.update((all) => ({ ...all, ...facts }));
      }
    } catch {
      // The value of the last build stays.
    }
  }
}
