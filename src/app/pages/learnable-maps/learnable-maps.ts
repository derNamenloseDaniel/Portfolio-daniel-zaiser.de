import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Clock } from '../../core/clock';
import { Facts } from '../../core/facts';
import { GithubLive } from '../../core/github-live';
import { I18n } from '../../core/i18n';
import { LearnMaps, MAPS_SNAPSHOT } from '../../core/learn-maps';
import { PROJECTS, previewPath, repoUrl } from '../../data/projects';
import { LearnGrowth } from '../../ui/learn-growth';
import { LearnWorld } from '../../ui/learn-world';

/**
 * The learnable maps in figures. Nothing on this page is typed in: see core/learn-maps.ts for
 * where the numbers come from and what happens when a source does not answer.
 */
@Component({
  selector: 'app-learnable-maps',
  imports: [RouterLink, LearnWorld, LearnGrowth],
  templateUrl: './learnable-maps.html',
  styleUrl: './learnable-maps.scss',
})
export class LearnableMaps {
  protected readonly i18n = inject(I18n);
  protected readonly facts = inject(Facts);
  protected readonly clock = inject(Clock);
  protected readonly data = inject(LearnMaps);
  private readonly github = inject(GithubLive);

  protected readonly code = repoUrl(PROJECTS.find((p) => p.name === this.data.project)!);
  protected readonly stick = ['teach', 'quiz', 'journey'];
  protected readonly hood = ['engine', 'duel', 'sync', 'data', 'tests'];

  constructor() {
    this.facts.ensure();
  }

  protected readonly tiles = computed(() => [
    { n: this.data.mapCount(), unit: 'maps' },
    { n: this.data.quizCount(), unit: 'quizzes' },
    { n: this.data.countryCount(), unit: 'countries' },
    { n: this.data.commits(), unit: 'commits' },
    { n: this.github.stats()[this.data.project].hours ?? 0, unit: 'hours' },
  ]);

  protected readonly progress = computed(() => {
    const all = MAPS_SNAPSHOT.streetView.length;
    const n = [...this.data.byCountry().keys()].filter((iso) => MAPS_SNAPSHOT.streetView.includes(iso)).length;
    const text = this.i18n.t('maps.world.progress').replace('{n}', String(n)).replace('{all}', String(all));
    const plus = this.i18n.t('maps.world.plus').replace('{n}', String(this.data.worldMaps().length));
    return { share: (n / all) * 100, text: `${text} ${plus}` };
  });

  protected readonly topics = computed(() => {
    const top = Math.max(...this.data.byCategory().map((c) => c.count));
    return this.data.byCategory().map((c) => ({ ...c, share: (c.count / top) * 100 }));
  });

  protected readonly latest = computed(() => this.data.releases().filter((r) => r.items.some((i) => i.text)).slice(0, 4));

  protected readonly countries = computed(() => {
    const named = [...this.data.byCountry().values()].map((maps) => ({ name: maps[0].country, maps }));
    const order = new Intl.Collator(this.i18n.lang());
    return [
      { name: this.i18n.t('maps.all.world'), maps: this.data.worldMaps() },
      ...named.sort((a, b) => order.compare(a.name, b.name)),
    ];
  });

  protected shot(step: string): string {
    const name = { teach: 'learnable-maps-teach', quiz: 'learnable-maps', journey: 'learnable-maps-overview' }[step];
    return previewPath(`${name}-${this.i18n.lang()}`);
  }

  protected number(n: number): string {
    return n.toLocaleString(this.i18n.locale());
  }
}
