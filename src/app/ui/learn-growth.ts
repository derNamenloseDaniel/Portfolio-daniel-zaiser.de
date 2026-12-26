import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { Clock } from '../core/clock';
import { I18n } from '../core/i18n';
import { LearnMaps } from '../core/learn-maps';
import { Bucket, CHANGE_KINDS, niceTicks } from '../core/stats-core';

/** Left: room for axis values. Right: room for the last value of the line. */
const LEFT = 34;
const RIGHT = 34;
const GAP = 44;
const PANELS = [
  { id: 'maps', height: 150 },
  { id: 'commits', height: 84 },
  { id: 'changes', height: 84 },
] as const;

/**
 * Growth of the learnable maps: maps online, commits and shipped changes, three charts with
 * their own scale above one time axis. Buckets and scales follow the data (days, later weeks,
 * months, years), so the figure works for week one as well as for year five.
 */
@Component({
  selector: 'app-learn-growth',
  templateUrl: './learn-growth.html',
  styleUrl: './learn-growth.scss',
})
export class LearnGrowth {
  protected readonly i18n = inject(I18n);
  protected readonly clock = inject(Clock);
  protected readonly data = inject(LearnMaps);
  protected readonly kinds = CHANGE_KINDS;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly width = signal(640);
  protected readonly left = LEFT;
  protected readonly right = RIGHT;
  /** Below the last chart: the dates. */
  protected readonly height = PANELS.reduce((sum, p) => sum + p.height + GAP, 28);

  protected readonly hovered = signal<number | null>(null);

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const watch = new ResizeObserver(([entry]) => this.width.set(Math.round(entry.contentRect.width)));
      watch.observe(this.host);
      destroy.onDestroy(() => watch.disconnect());
    });
  }

  private readonly buckets = computed(() => this.data.timeline().buckets);
  private readonly slot = computed(() => (this.width() - LEFT - RIGHT) / this.buckets().length);
  private readonly center = (i: number) => LEFT + (i + 0.5) * this.slot();

  protected readonly active = computed(() => {
    const i = Math.min(this.hovered() ?? Infinity, this.buckets().length - 1);
    return { bucket: this.buckets()[i], x: this.center(i), label: this.label(this.buckets()[i]) };
  });

  protected readonly panels = computed(() => {
    let top = 0;
    return PANELS.map((p) => {
      top += GAP;
      const base = top + p.height;
      const value = (b: Bucket) => (p.id === 'changes' ? b.new + b.better + b.fixed : b[p.id]);
      const ticks = niceTicks(Math.max(...this.buckets().map(value)));
      const scale = p.height / ticks[ticks.length - 1];
      const y = (n: number) => base - n * scale;
      const panel = {
        id: p.id,
        title: this.i18n.t(`maps.growth.${p.id}`),
        top,
        base,
        ticks: ticks.map((n) => ({ n: this.number(n), y: y(n) })),
      };
      top = base;
      return { ...panel, y };
    });
  });

  protected readonly line = computed(() => {
    const { y, base } = this.panels()[0];
    const points = this.buckets().map((b, i) => `${this.center(i).toFixed(1)} ${y(b.maps).toFixed(1)}`);
    const last = this.buckets().length - 1;
    return {
      line: `M${points.join('L')}`,
      area: `M${this.center(0)} ${base}L${points.join('L')}L${this.center(last)} ${base}Z`,
      end: { x: this.center(last), y: y(this.buckets()[last].maps), n: this.number(this.buckets()[last].maps) },
    };
  });

  protected readonly columns = computed(() => {
    const width = Math.max(2, Math.min(24, this.slot() * 0.62));
    const [, commits, changes] = this.panels();
    return this.buckets().map((b, i) => {
      const x = this.center(i) - width / 2;
      const kinds = CHANGE_KINDS.filter((k) => b[k]);
      let sum = 0;
      return {
        key: b.start,
        slotX: LEFT + i * this.slot(),
        slotWidth: this.slot(),
        commits: b.commits ? bar(x, commits.y(b.commits), width, commits.base, true) : '',
        changes: kinds.map((kind, k) => {
          // A gap of 2 px separates the parts of a column; only the top one is rounded.
          const from = changes.y(sum) - (k ? 2 : 0);
          sum += b[kind];
          return { kind, d: bar(x, Math.min(changes.y(sum), from - 1), width, from, k === kinds.length - 1) };
        }),
      };
    });
  });

  /** As many dates as fit, always including the last one. */
  protected readonly dates = computed(() => {
    const buckets = this.buckets();
    const every = Math.ceil(58 / this.slot());
    return buckets
      .map((b, i) => ({ x: this.center(i), text: this.short(b.start), i }))
      .filter(({ i }) => (buckets.length - 1 - i) % every === 0);
  });

  protected readonly table = computed(() => this.buckets().map((b) => ({ ...b, label: this.label(b) })).reverse());

  protected number(n: number): string {
    return new Intl.NumberFormat(this.i18n.locale(), n < 10_000 ? {} : { notation: 'compact' }).format(n);
  }

  protected point(event: PointerEvent): void {
    const x = event.clientX - this.host.getBoundingClientRect().left;
    this.hovered.set(Math.max(0, Math.min(this.buckets().length - 1, Math.floor((x - LEFT) / this.slot()))));
  }

  private label(b: Bucket): string {
    const { unit } = this.data.timeline();
    if (unit === 'week') {
      return `${this.i18n.t('maps.growth.week')} ${this.clock.date(b.start)}`;
    }
    return this.clock.date(
      b.start,
      unit === 'day'
        ? { weekday: 'short', day: 'numeric', month: 'short' }
        : unit === 'month'
          ? { month: 'long', year: 'numeric' }
          : { year: 'numeric' },
    );
  }

  private short(day: string): string {
    const { unit } = this.data.timeline();
    return this.clock.date(
      day,
      unit === 'year' ? { year: 'numeric' } : unit === 'month' ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' },
    );
  }
}

/** A column with its top corners rounded, if there is room for that. */
function bar(x: number, y: number, width: number, base: number, round: boolean): string {
  const r = round ? Math.min(4, width / 2, base - y) : 0;
  return `M${x} ${base}V${y + r}q0 ${-r} ${r} ${-r}h${width - 2 * r}q${r} 0 ${r} ${r}V${base}Z`;
}
