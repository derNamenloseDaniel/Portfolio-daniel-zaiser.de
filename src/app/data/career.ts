import { LText } from '../core/i18n';

/** First day of the first Angular job; every "years of" on this site is counted from here. */
export const ANGULAR_SINCE = '2018-08-01';
export const CERT_VALID_UNTIL = '2028-12-31';

export interface Station {
  role: LText;
  company: string;
  location: string;
  from: string;
  /** Empty string = current position. */
  to: string;
  about: LText;
  /** Only for the current position: one sentence for the start page. */
  now?: LText;
  points: LText[];
}

/**
 * The only list of jobs. Newest first; the one without an end is the current one. The start
 * page takes its sentence about the current job from here, so ending a job here removes it
 * there, too.
 */
export const STATIONS: Station[] = [
  {
    role: { en: 'Senior Fullstack Developer', de: 'Senior Fullstack Developer' },
    company: 'Funk Gruppe GmbH',
    location: 'Hamburg',
    from: '08/2024',
    to: '',
    about: {
      en: 'Independent insurance broker and risk-management consultancy.',
      de: 'Unabhängiger Versicherungsmakler und Berater für Risikomanagement.',
    },
    now: {
      en: 'Currently migrating enterprise legacy systems to modern Angular at Funk Gruppe in Hamburg.',
      de: 'Aktuell migriere ich bei der Funk Gruppe in Hamburg Enterprise-Altsysteme in eine moderne Angular-Welt.',
    },
    points: [
      {
        en: 'Migration of a WPF legacy system into a modern Angular environment, including re-implementation of individual subsystems.',
        de: 'Migration des WPF-Altsystems in eine moderne Angular-Umgebung, inklusive Neuimplementation einzelner Teilsysteme.',
      },
      {
        en: 'Responsible for deployments and monitoring via Azure DevOps and Hangfire.',
        de: 'Verantwortlich für Deployments und Monitoring per Azure DevOps und Hangfire.',
      },
      {
        en: 'Angular knowledge kept current (signals, new template syntax); picked up .NET and C# along the way.',
        de: 'Angular-Kenntnisse laufend aktuell gehalten (Signals, neue Templatesyntax); dazu .NET und C# angeeignet.',
      },
    ],
  },
  {
    role: { en: 'Software Developer', de: 'Software Developer' },
    company: 'CGM (CompuGroup Medical) — CLICKDOC Pro',
    location: 'Koblenz',
    from: '07/2021',
    to: '07/2024',
    about: {
      en: 'Listed health-tech company building software for medical practices, pharmacies and hospitals.',
      de: 'Börsennotiertes Gesundheits-IT-Unternehmen: Software für Arztpraxen, Apotheken und Krankenhäuser.',
    },
    points: [
      {
        en: 'Core area: calendar & appointment search — maintenance and extension of the application.',
        de: 'Hauptaufgabenbereich: Kalender & Terminsuche — Wartung und Erweiterung der Applikation.',
      },
      {
        en: 'Frontend with Angular, TypeScript and Canvas; Angular/TypeScript knowledge raised to senior level.',
        de: 'Frontend mit Angular, Typescript und Canvas; Angular-/Typescript-Kenntnisse auf Senior-Level erhöht.',
      },
    ],
  },
  {
    role: { en: 'Web Developer', de: 'Web Entwickler' },
    company: 'Berge & Meer Touristik GmbH',
    location: 'Rengsdorf',
    from: '08/2018',
    to: '07/2021',
    about: {
      en: 'Tour operator in Rhineland-Palatinate; TUI subsidiary until 2019, sole operator behind Aldi travel.',
      de: 'Reiseveranstalter in Rheinland-Pfalz; Tochter der TUI bis 2019, alleiniger Veranstalter hinter Aldi-Reisen.',
    },
    points: [
      {
        en: 'Frameworks: Angular & Ruby on Rails; responsible for maintenance and development of the B&M website, partner sites and booking flow.',
        de: 'Frameworks: Angular & Ruby on Rails; zuständig für Wartung und Entwicklung der B&M-Webseite, Partnerseiten und Buchungsstrecke.',
      },
      {
        en: 'Project lead for the entry-requirements information service (API).',
        de: 'Projektleitung Einreiseinformationen (API).',
      },
      {
        en: 'Built an interactive world map showing all Berge & Meer products.',
        de: 'Entwicklung einer interaktiven Weltkarte mit Übersicht aller Produkte von Berge & Meer.',
      },
    ],
  },
];

export const currentStation = () => STATIONS.find((s) => !s.to);
export const companyCount = () => new Set(STATIONS.map((s) => s.company)).size;

/** Full years between a day and today. */
export function yearsSince(day: string, now = new Date()): number {
  const from = new Date(`${day}T00:00:00`);
  const years = now.getFullYear() - from.getFullYear();
  const reached = now >= new Date(from.getFullYear() + years, from.getMonth(), from.getDate());
  return reached ? years : years - 1;
}
