import { Component, VERSION, inject } from '@angular/core';
import { I18n } from '../../core/i18n';
import { LINKEDIN_URL } from '../../app';
import { CERT_VALID_UNTIL, STATIONS } from '../../data/career';

@Component({
  selector: 'app-recruiters',
  imports: [],
  templateUrl: './recruiters.html',
  styleUrl: './recruiters.scss',
})
export class Recruiters {
  protected readonly i18n = inject(I18n);
  protected readonly linkedin = LINKEDIN_URL;

  protected readonly certKey =
    Date.now() <= Date.parse(CERT_VALID_UNTIL) ? 'rec.cert.angular' : 'rec.cert.angular.expired';

  protected readonly skills = [
    `Angular (up to v${VERSION.major}: Signals, new template syntax)`, 'TypeScript / JavaScript', 'HTML', 'CSS / SCSS / SASS',
    'RxJS', 'NgRx Store', 'REST APIs', 'Node.js', 'Ruby on Rails', 'C# / .NET',
    'Azure DevOps', 'CI/CD', 'Hangfire', 'Docker', 'Git', 'TDD / BDD', 'PWA',
    'Chrome Extension development', 'Agile / Scrum', 'Jira',
  ];
  protected readonly stations = STATIONS;
}
