import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n';
import { Clock } from '../../core/clock';
import { Facts } from '../../core/facts';
import { GithubLive } from '../../core/github-live';
import { LearnMaps } from '../../core/learn-maps';
import { ANGULAR_SINCE, companyCount, currentStation, yearsSince } from '../../data/career';
import { PROJECTS } from '../../data/projects';
import { LearnWorld } from '../../ui/learn-world';
import { GITHUB_URL, LINKEDIN_URL } from '../../app';

@Component({
  selector: 'app-home',
  imports: [RouterLink, LearnWorld],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  protected readonly i18n = inject(I18n);
  protected readonly linkedin = LINKEDIN_URL;
  protected readonly github = GITHUB_URL;

  protected readonly facts = inject(Facts);
  protected readonly clock = inject(Clock);
  protected readonly maps = inject(LearnMaps);
  private readonly live = inject(GithubLive);

  constructor() {
    this.facts.ensure();
  }

  protected readonly yearsOfAngular = yearsSince(ANGULAR_SINCE);
  protected readonly companies = companyCount();
  protected readonly job = currentStation()?.now;

  /** The projects with the newest commits; follows GitHub, nothing to maintain here. */
  protected readonly recent = computed(() =>
    this.live
      .recent()
      .map((r) => ({ ...r, project: PROJECTS.find((p) => p.name === r.name || p.publicRepo === r.name) }))
      .filter((r) => r.project)
      .slice(0, 5)
      .map((r) => ({ name: r.project!.title ? this.i18n.pick(r.project!.title) : r.project!.name, last: r.last })),
  );
  protected readonly repoCount = PROJECTS.length;

  protected readonly techStack = [
    'Angular', 'TypeScript', 'RxJS', 'Signals', 'NgRx', 'SCSS/SASS',
    'Node.js', 'C# / .NET', 'Azure DevOps', 'Docker', 'REST APIs', 'PWA',
    'TDD/BDD', 'Git', 'Agile / Scrum',
  ];
}
