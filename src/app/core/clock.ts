import { Injectable, inject, signal } from '@angular/core';
import { I18n } from './i18n';

const DAY = 864e5;
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365.25 * DAY],
  ['month', 30.44 * DAY],
  ['week', 7 * DAY],
  ['day', DAY],
  ['hour', 36e5],
  ['minute', 6e4],
];

/** Dates in the language of the page, and relative times that keep counting while it is open. */
@Injectable({ providedIn: 'root' })
export class Clock {
  private readonly i18n = inject(I18n);
  private readonly now = signal(Date.now());

  constructor() {
    setInterval(() => this.now.set(Date.now()), 60_000);
  }

  /** "2 hours ago" / "vor 2 Stunden" */
  ago(at: string): string {
    const past = Math.max(0, this.now() - Date.parse(at));
    const [unit, size] = UNITS.find(([, ms]) => past >= ms) ?? UNITS[UNITS.length - 1];
    const format = new Intl.RelativeTimeFormat(this.i18n.lang(), { numeric: 'auto' });
    return format.format(-Math.floor(past / size), unit);
  }

  /** "Dec 26, 2026" / "26. Dez. 2026". A day key ("2026-12-26") stays that day everywhere. */
  date(at: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
    const timeZone = at.length === 10 ? 'UTC' : undefined;
    return new Intl.DateTimeFormat(this.i18n.locale(), { ...options, timeZone }).format(new Date(at));
  }
}
