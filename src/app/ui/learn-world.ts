import { Component, booleanAttribute, computed, inject, input, signal } from '@angular/core';
import shapes from '../data/world.json';
import { I18n } from '../core/i18n';
import { LearnMaps, MAPS_SNAPSHOT } from '../core/learn-maps';

/**
 * World map of the learnable maps: the more maps a country has, the stronger its color.
 * The outlines never change, everything else comes from the live catalog. A new country lights
 * up by itself.
 */
@Component({
  selector: 'app-learn-world',
  template: `
    <svg
      viewBox="0 20 2600 1670"
      role="img"
      [attr.aria-label]="summary()"
      (pointermove)="point($event)"
      (pointerleave)="hovered.set(null)"
      (click)="select($event)"
    >
      @for (c of countries(); track c.iso) {
        <path [attr.d]="c.d" [attr.class]="c.style" [class.on]="c.iso === active()" [attr.data-iso]="c.iso" />
      }
    </svg>

    @if (!compact()) {
      <div class="below">
        <p class="readout">
          @if (activeMaps(); as maps) {
            <strong>{{ maps[0].country }}</strong>
            @for (m of maps; track m.key) {
              <a [href]="data.url(m.page)" target="_blank" rel="noopener">{{ m.topic }}</a>
            }
          } @else {
            <span class="muted">{{ i18n.t('maps.world.hint') }}</span>
          }
        </p>
        <ul class="legend">
          @for (n of steps; track n) {
            <li><i [class]="'n' + n"></i>{{ n }}{{ n === steps.length ? '+' : '' }}</li>
          }
          <li><i class="open"></i>{{ i18n.t('maps.world.open') }}</li>
          <li><i class="none"></i>{{ i18n.t('maps.world.none') }}</li>
        </ul>
      </div>
    }
  `,
  styleUrl: './learn-world.scss',
  host: { '[class.compact]': 'compact()' },
})
export class LearnWorld {
  readonly compact = input(false, { transform: booleanAttribute });

  protected readonly i18n = inject(I18n);
  protected readonly data = inject(LearnMaps);
  protected readonly steps = [1, 2, 3];

  protected readonly hovered = signal<string | null>(null);
  /** Stays after a click or tap, so that the links below can be reached. */
  private readonly selected = signal<string | null>(null);
  protected readonly active = computed(() => this.hovered() ?? this.selected());
  protected readonly activeMaps = computed(() => this.data.byCountry().get(this.active() ?? ''));

  protected readonly countries = computed(() => {
    const maps = this.data.byCountry();
    return Object.entries(shapes as Record<string, string>).map(([iso, d]) => {
      const count = maps.get(iso)?.length ?? 0;
      const style = count
        ? `has n${Math.min(count, this.steps.length)}`
        : MAPS_SNAPSHOT.streetView.includes(iso)
          ? 'open'
          : 'none';
      return { iso, d, style };
    });
  });

  protected readonly summary = computed(() => {
    const names = [...this.data.byCountry().values()].map((maps) => maps[0].country);
    return `${this.i18n.t('maps.world.alt')} ${new Intl.ListFormat(this.i18n.lang()).format(names)}.`;
  });

  protected point(event: PointerEvent): void {
    if (event.pointerType !== 'touch' && !this.compact()) {
      this.hovered.set(this.covered(event));
    }
  }

  protected select(event: Event): void {
    if (!this.compact()) {
      this.selected.set(this.covered(event));
    }
  }

  private covered(event: Event): string | null {
    const iso = (event.target as SVGElement).dataset['iso'] ?? '';
    return this.data.byCountry().has(iso) ? iso : null;
  }
}
