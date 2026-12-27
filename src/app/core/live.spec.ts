import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { yearsSince } from '../data/career';
import { GAMES } from '../data/games';
import { PROJECTS } from '../data/projects';
import { LearnableMaps } from '../pages/learnable-maps/learnable-maps';
import { Projects } from '../pages/projects/projects';
import { Facts } from './facts';
import { GithubLive, SNAPSHOT } from './github-live';
import { I18n } from './i18n';
import { LearnMaps, MAPS_SNAPSHOT } from './learn-maps';
import { TRANSLATIONS } from './translations';

const answer = (body: unknown) => new Response(typeof body === 'string' ? body : JSON.stringify(body));

describe('live data', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('shows the snapshot with its date when nothing answers', async () => {
    const calls = vi.fn(() => Promise.reject(new Error('offline')));
    vi.stubGlobal('fetch', calls);
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const page = TestBed.createComponent(LearnableMaps);
    await page.whenStable();
    await vi.waitFor(() => expect(TestBed.inject(LearnMaps).state()).toBe('snapshot'));
    await page.whenStable();

    const text = (page.nativeElement as HTMLElement).textContent;
    expect(text).toContain(`v${TestBed.inject(LearnMaps).version()}`);
    expect(text).toContain(TestBed.inject(I18n).t('maps.live.site'));
    expect(TestBed.inject(LearnMaps).asOf()).toEqual({ site: MAPS_SNAPSHOT.takenAt, github: SNAPSHOT.takenAt });
    // A second visit right after a failure does not ask GitHub again.
    const asked = calls.mock.calls.length;
    TestBed.resetTestingModule();
    TestBed.inject(GithubLive).ensure();
    expect(calls.mock.calls.length).toBe(asked);
    expect(TestBed.inject(GithubLive).state()).toBe('snapshot');
  });

  it('adds new commits to the snapshot and splits them between repo and folder', async () => {
    const commit = { html_url: 'u', commit: { message: 'm\nbody', author: { name: 'Someone', date: '2030-01-02T10:00:00Z' } } };
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('/users/')) {
        return answer([{ name: 'random', language: 'JavaScript', pushed_at: '2030-01-02T10:00:00Z' }]);
      }
      return answer(url.includes('path=geoguessr') ? [commit, commit] : [commit, commit, commit]);
    });
    const live = TestBed.inject(GithubLive);
    live.ensure();
    await vi.waitFor(() => expect(live.state()).toBe('live'));
    expect(live.stats()['learnable-maps'].commits).toBe(SNAPSHOT.repos['learnable-maps'].commits + 2);
    expect(live.stats()['random'].commits).toBe(SNAPSHOT.repos['random'].commits + 1);
    expect(live.recent()[0].name).toBe('learnable-maps');
  });
});

describe('texts and data', () => {
  it('has a value for every {token}', () => {
    const facts = TestBed.inject(Facts);
    // {n} and {all} are filled in where the text is shown.
    const open = (value: unknown) => facts.fill(JSON.stringify(value)).match(/\{(?!n\}|all\})[a-z]\w*\}/gi) ?? [];
    expect(open([TRANSLATIONS, PROJECTS, GAMES])).toEqual([]);
  });

  it('has both languages for every text', () => {
    expect(Object.keys(TRANSLATIONS.de).sort()).toEqual(Object.keys(TRANSLATIONS.en).sort());
  });

  it('says on every project card when it was last updated', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
    const page = TestBed.createComponent(Projects);
    await page.whenStable();
    const times = [...(page.nativeElement as HTMLElement).querySelectorAll<HTMLTimeElement>('.feat time, .item time')];
    expect(times.length).toBe(PROJECTS.length);
    expect(times.filter((t) => Number.isNaN(Date.parse(t.dateTime)) || !t.textContent.trim())).toEqual([]);
    vi.unstubAllGlobals();
  });

  it('has numbers for every project', () => {
    const missing = PROJECTS.filter((p) => !SNAPSHOT.repos[p.name] && !p.stats).map((p) => p.name);
    expect(missing).toEqual([]);
  });

  it('counts full years only', () => {
    expect(yearsSince('2018-08-01', new Date(2027, 6, 31))).toBe(8);
    expect(yearsSince('2018-08-01', new Date(2027, 7, 1))).toBe(9);
  });
});
