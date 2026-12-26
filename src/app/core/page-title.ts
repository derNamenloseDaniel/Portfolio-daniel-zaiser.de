import { Injectable, effect, inject, signal } from '@angular/core';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { I18n } from './i18n';

/** Route titles are translation keys; the tab title follows the page and its language. */
@Injectable({ providedIn: 'root' })
export class PageTitle extends TitleStrategy {
  private readonly i18n = inject(I18n);
  private readonly key = signal('title.home');

  constructor() {
    super();
    effect(() => {
      const text = this.i18n.t(this.key());
      document.title = this.key().startsWith('title.') ? text : `${text} — Daniel Zaiser`;
    });
  }

  override updateTitle(state: RouterStateSnapshot): void {
    this.key.set(this.buildTitle(state) ?? 'title.home');
  }
}
