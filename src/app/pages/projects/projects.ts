import { Component, computed, inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n';
import { Clock } from '../../core/clock';
import { Facts } from '../../core/facts';
import { GithubLive } from '../../core/github-live';
import { HoverPreview } from '../../core/hover-preview';
import { LearnMaps } from '../../core/learn-maps';
import { LANGUAGE_COLORS, PROJECTS, Project, previewUrl, repoUrl } from '../../data/projects';
import { LearnWorld } from '../../ui/learn-world';

/**
 * Order of the big "Ausgewählte Projekte" cards. Only projects with `featured` data in
 * projects.ts may appear here; the order is by strength, not by date.
 */
const FEATURED_ORDER = [
  'learnable-maps',
  'anime-kalender-de',
  'chrome-utilities',
  'obs-disk-replay-buffer',
  'stardust-to-singularity',
  'incremental-adventure',
  'malazan-cyoa',
];

@Component({
  selector: 'app-projects',
  imports: [RouterLink, NgTemplateOutlet, LearnWorld],
  templateUrl: './projects.html',
  styleUrl: './projects.scss',
  // The floating preview is anchored to fixed coordinates captured at mouseenter;
  // scrolling would let it drift away from its card, so close it instead.
  host: { '(window:scroll)': 'hidePreview()' },
})
export class Projects {
  protected readonly i18n = inject(I18n);
  protected readonly repoUrl = repoUrl;
  protected readonly facts = inject(Facts);
  protected readonly clock = inject(Clock);
  protected readonly live = inject(GithubLive);
  protected readonly maps = inject(LearnMaps);

  constructor() {
    this.facts.ensure();
  }

  protected titleOf(p: Project): string {
    return p.title ? this.i18n.pick(p.title) : p.name;
  }

  protected demoOf(p: Project): string | undefined {
    return typeof p.demo === 'object' ? this.i18n.pick(p.demo) : p.demo;
  }

  protected previewOf(p: Project): string {
    return previewUrl(p, this.i18n.lang());
  }

  protected readonly featured = FEATURED_ORDER.map((n) => PROJECTS.find((p) => p.name === n)).filter(
    (p): p is Project & { featured: NonNullable<Project['featured']> } => !!p?.featured,
  );

  private readonly rest = PROJECTS.filter((p) => !FEATURED_ORDER.includes(p.name));

  /** Compact sections below the featured block; unfinished work goes behind a <details>. */
  protected readonly sections = [
    { id: 'serious', icon: '💼', titleKey: 'projects.serious', items: this.rest.filter((p) => p.category === 'serious') },
    { id: 'guides', icon: '📘', titleKey: 'projects.guides', items: this.rest.filter((p) => p.category === 'guides') },
    { id: 'fun', icon: '🎮', titleKey: 'projects.fun', items: this.rest.filter((p) => p.category === 'fun') },
  ];
  protected readonly abandoned = this.rest.filter((p) => p.category === 'abandoned');

  // ===== Numbers: live from GitHub on top of the last build, private repos from projects.ts =====
  protected commitsOf(p: Project): number {
    return this.live.stats()[p.name]?.commits ?? p.stats?.commits ?? 0;
  }

  /** Commits made by hand; bot commits (data updates, version bumps) are counted separately. */
  protected manualOf(p: Project): number {
    return this.live.stats()[p.name]?.hand ?? this.commitsOf(p);
  }

  protected autoOf(p: Project): number {
    return this.commitsOf(p) - this.manualOf(p);
  }

  /**
   * The estimate, scaled with the commits by hand made since it was given. Ten are added on
   * both sides, so that one more commit in a tiny repo does not double its hours.
   */
  protected hoursOf(p: Project): number {
    const measured = this.live.stats()[p.name]?.hours;
    return measured ?? p.estHours * Math.max(1, (this.manualOf(p) + 10) / (p.estCommits + 10));
  }

  protected startedOf(p: Project): string {
    return this.live.stats()[p.name]?.started ?? p.stats?.started ?? '';
  }

  /** Moment of the last change: the newest release of the maps, for all others the newest commit. */
  protected updatedOf(p: Project): string {
    return p.name === this.maps.project ? this.maps.updatedAt() : (this.live.stats()[p.name]?.last ?? p.stats?.lastTouched ?? '');
  }

  protected lastTouchedOf(p: Project): string {
    return this.updatedOf(p).slice(0, 7);
  }

  protected langOf(p: Project): string {
    const live = this.live.stats()[p.name];
    return live ? (live.language ?? 'Markdown') : (p.stats?.language ?? '');
  }

  protected privateNote(p: Project): string {
    return `${this.i18n.t('projects.repo.private.tooltip')} ${this.clock.date(p.stats?.asOf ?? '')}.`;
  }

  protected langColor(p: Project): string {
    return LANGUAGE_COLORS[this.langOf(p)] ?? 'var(--text-2)';
  }

  protected hasRepoLink(p: Project): boolean {
    return !p.repoPrivate || !!p.publicRepo;
  }

  // ===== Summary strip =====
  protected readonly projectCount = PROJECTS.length;
  protected readonly totalCommits = computed(() => PROJECTS.reduce((sum, p) => sum + this.commitsOf(p), 0));
  protected readonly totalManual = computed(() => PROJECTS.reduce((sum, p) => sum + this.manualOf(p), 0));
  protected readonly totalAuto = computed(() => this.totalCommits() - this.totalManual());
  protected readonly totalHours = computed(() => Math.round(PROJECTS.reduce((sum, p) => sum + this.hoursOf(p), 0) / 10) * 10);
  protected readonly yearsActive = computed(
    () => new Date().getFullYear() - Math.min(...PROJECTS.map((p) => +this.startedOf(p).slice(0, 4))),
  );

  /** Fresh = touched within the last 6 months; drives the small green dot. */
  protected isFresh(p: Project): boolean {
    const lastTouched = this.lastTouchedOf(p);
    const now = new Date();
    const months = (now.getFullYear() - +lastTouched.slice(0, 4)) * 12 + (now.getMonth() + 1 - +lastTouched.slice(5, 7));
    return months < 6;
  }

  // ===== Rich hover preview (shared with the arcade page, see HoverPreview) =====
  private readonly preview = new HoverPreview<Project>();
  protected readonly hoveredPreview = this.preview.item;
  protected readonly previewPos = this.preview.pos;

  protected showPreview(p: Project, ev: MouseEvent): void {
    if (p.preview) {
      this.preview.show(p, ev);
    }
  }

  protected hidePreview(): void {
    this.preview.hide();
  }

  /** "2022-09" → "09/2022" */
  protected month(ym: string): string {
    const [y, m] = ym.split('-');
    return `${m}/${y}`;
  }

  protected span(p: Project): string {
    const from = this.month(this.startedOf(p));
    const to = this.month(this.lastTouchedOf(p));
    return from === to ? from : `${from} – ${to}`;
  }

  protected formatNumber(n: number): string {
    return n.toLocaleString(this.i18n.lang() === 'de' ? 'de-DE' : 'en-US');
  }
}
