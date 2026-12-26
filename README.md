# daniel-zaiser.de — Portfolio

Professional portfolio of **Daniel Zaiser**, Senior Software Developer (Angular since 2018).

Built with **Angular** — standalone components, signals, lazy routes, zoneless. Bilingual
(DE/EN, runtime toggle). Glass design, dark and light (follows the system, switch in the header). No trackers, no cookies, no external fonts.

## Sections

- **Home** — intro, quick stats, the learnable maps, audience split (visitors vs. recruiters),
  what was worked on last
- **Projects** — all public GitHub repos, split into serious & fun, with commit counts,
  development spans and honest time estimates
- **Projects → Learnable maps** (`/projects/learnable-maps`) — infographic about the maps for
  GeoGuessr, drawn from live data
- **For Recruiters** — experience timeline, skills, certificates, languages
- **Old Website** — the previous hand-crafted daniel-zaiser.de (2020–2023), preserved verbatim
  in [`website/`](website/) and served at `/archive/`

Contact is intentionally LinkedIn-only — no contact form, no email address anywhere in this
codebase.

## Development

```bash
yarn            # install
yarn start      # dev server at http://localhost:4200
yarn build      # production build to dist/portfolio/browser
yarn test       # unit tests
```

## Numbers that keep themselves up to date

Nothing that can grow is typed in. Three layers, each covering for the one above:

1. **Live** — the browser asks GitHub which repos changed (`src/app/core/github-live.ts`, usually
   three to five requests per 20 minutes, of 60 allowed) and reads the data files of the learnable
   maps from their own site (`src/app/core/learn-maps.ts`).
2. **Snapshot** — `node tools/snapshot.mjs` writes `src/app/data/snapshot.json` and
   `learn-maps.json` before every deployment, at least once a night. When a request fails, the
   page shows these numbers and says from when they are.
3. **Texts** contain tokens such as `{maps}` or `{animeTitles}`; `src/app/core/facts.ts` lists them.

Preview images of projects with new commits are taken again by
`node tools/capture-previews.js --stale`. By hand remains: `node tools/update-private-stats.js`
(private repos, needs a logged-in `gh`) and `src/app/data/career.ts`.

## Hosting

The build output in `dist/portfolio/browser/` is fully static. The live site runs on
**Cloudflare Pages** (setup: `docs/anleitung-cloudflare-pages.md`). Deploy notes:

1. GitHub Actions builds (`.github/workflows/deploy.yml`: push to `main`, and every night) and
   uploads `dist/portfolio/browser/` to Cloudflare Pages. `check.yml` builds and tests pull requests.
2. `public/_redirects` (`/* /index.html 200`) makes direct URLs like `/projects` work.
   For classic hosting there is still a `.htaccess` with `FallbackResource /index.html`
   (Apache); on nginx, use `try_files $uri $uri/ /index.html;`.
3. The old-site archive is emitted to `/archive/` automatically during the build.

## Privacy

- `.secrets/` (CV, references) is gitignored — never commit it.
- The archived old site had a page with plain-text contact details; those were redacted
  before publishing (original kept privately).
