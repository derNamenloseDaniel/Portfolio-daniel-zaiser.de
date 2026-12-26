import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';

export type Theme = 'light' | 'dark';

/** Also read by the script in index.html, which sets the theme before the first paint. */
const STORAGE_KEY = 'dz-theme';

/** Follows the system until the visitor picks the other theme. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly root = inject(DOCUMENT).documentElement;
  private readonly system = signal<Theme>('dark');
  private readonly chosen = signal<Theme | null>(stored());
  readonly theme = computed(() => this.chosen() ?? this.system());

  constructor() {
    if (typeof matchMedia !== 'undefined') {
      const light = matchMedia('(prefers-color-scheme: light)');
      const read = () => this.system.set(light.matches ? 'light' : 'dark');
      read();
      light.addEventListener('change', read);
    }
    effect(() => {
      this.root.dataset['theme'] = this.theme();
    });
  }

  toggle(): void {
    const next = this.theme() === 'dark' ? 'light' : 'dark';
    const chosen = next === this.system() ? null : next;
    this.chosen.set(chosen);
    if (chosen) {
      localStorage.setItem(STORAGE_KEY, chosen);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }
}

function stored(): Theme | null {
  const value = localStorage.getItem(STORAGE_KEY);
  return value === 'light' || value === 'dark' ? value : null;
}
