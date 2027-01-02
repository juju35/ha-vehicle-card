# Repository guide for agents

## Commits
- Write every commit message in **English**, following **Conventional Commits**:
  `type(scope): subject` — types: `feat`, `fix`, `chore`, `docs`, `style`, `refactor`,
  `perf`, `test`, `build`, `ci`, `revert`. Subject in imperative mood, lower case,
  no trailing period, ≤ 72 chars.
- Author identity must be **juju35** (`juju35 <julienstephan29@gmail.com>`), never an assistant identity.
- Messages are checked by **commitlint** (Conventional Commits) via the pre-commit
  `commit-msg` hook; run `pre-commit install` once so the hook is active locally.
- **External contributions**: add the contributor as a commit **co-author** (their GitHub
  noreply address) **only** when they supplied a patch/PR or a translation — never for a
  mere idea or feature issue.
- Keep history clean and linear: small, focused commits, one logical change each.
- `main` is protected by a ruleset: **squash-merge only**, the commit message is the PR
  **title + description** (not the commit list, so the screenshots bot's commits never
  reach `main`); tags follow a `v*` ruleset.

## Before opening a PR — run the checks locally
CI mirrors these; running them first avoids round-trips:
```sh
pre-commit run -a
npx --yes jscpd@5.4.2 .
npm run check
node --test test/*.test.mjs
```

## Releasing — how it works here
**No merge publishes a release**, a `feat` or a `fix` included: a release is started by hand only, with the Release
workflow (`gh workflow run release.yml`), when the maintainer asks for it. It publishes the version of `main` if it
has no tag yet. The notes
gather the CHANGELOG sections of every version since the previous tag.
`release-notes.sh` opens them with a call for support (Buy Me a Coffee, a star): never write these in the CHANGELOG.
**Never create a tag by hand.**
`dist/` is **not** committed — the bundle is built in CI and attached to the release.

The `Version consistency` check (validate.yml) requires the **same version in every place**,
or the release fails.

## Bumping the version
This is a **CARD** repo. A bump is complete only when **every** file below
carries the new version, updated together in one commit:
1. `CHANGELOG.md` → add a "## X.Y.Z - YYYY-MM-DD" section at the top (`### Features` | `Fixes` | `Performance` | `Maintenance`).
2. `package.json` → `"version": "X.Y.Z"`.
3. `package-lock.json` → run `npm install` so its version matches (CI checks it).
- Bump rule: `fix` → patch, `feat` → minor, breaking change → major.
- **Bump only when what users install changes** (shipped code, translations, assets of the
  release). CI, workflows, tests, screenshots, README, lint config, CLAUDE.md: no bump, no
  CHANGELOG entry, no version in the title (e.g. `ci: …`, `docs: …`, `test: …`, `chore: …`).
- A change that waits for the next version goes under `## Unreleased` at the top of the changelog, without a
  bump; the next bump turns that heading into its own `## X.Y.Z - YYYY-MM-DD` section.
- A bumping PR/commit title carries the version in parentheses, e.g. `feat: new option (X.Y.Z)`.

## README layout
- Header order: H1, then the badge row, then the repo's **own logo** centered under the badges —
  `<p align="center"><img src=".../images/icon.svg" width="120"></p>`.
- Keep the call for support under the logo (the Buy Me a Coffee button and a star, short): the Marketplace hides the badge row.
- **Brand logos**: right after the own logo, a centered `<p align="center">` row of the
  supported brands’ logos
  (`images/*.png|svg`), each linking to the brand site where relevant.
- Keep image `width`/`height` bounded so it doesn't render oversized (HACS/Marketplace).
- The README is consumed by the **homeassistant-projects** showcase site at build — keep its
  structure intact. Keep the **Marketplace** install section (badge/button, "Settings →
  Marketplace → Add from link", `/local/community/` resources) and the **Buy Me a Coffee**
  link; the public description must not mention the author's city.

## Supported integrations
This builds on other Home Assistant integrations, so keep the `## Supported integrations` section (title verbatim) listing the HA integrations it works on top of, with a link to each.

## Source layout
- `src/` holds ES modules (entry `src/index.js`), concatenated in the order of the entry file by `scripts/bundle.mjs` (called by `scripts/build.mjs`) into the classic script the card ships as: import lines removed, `export` keywords dropped. Modules share one scope, so keep top-level names unique across modules; a new module must be listed in the entry file.
- Translations: one file per language in `i18n/<lang>.js` (`export default { … };`), gathered by the table file next to them and rebuilt into a single object literal at build for `scripts/i18n-split.mjs`.
- Tests evaluate the bundle (`test/source.mjs`), not a source file.
- `src/catalogue.js`: the drawings of juju35/vehicle-images, on jsDelivr. Nothing is asked to it before a car is chosen (`car`) or the catalogue opened in the editor; never copy a drawing into this repository. `src/picture-picker.js` is the picture part shared by the three editors.
- `npm run build` ends with `scripts/minify.mjs` (esbuild): what is released and captured is minified, never the sources or what the unit tests read.

## Translations
- English is the source. Keep every language in sync when a user-facing string changes.
- Languages to keep in sync: en, fr, de, es, it, nl, pt, pl, sr, sr-Latn, ro, da, sv, bg, ru, uk, hu, sk, cs, sl, lv, el (no Irish or Maltese).
- Card UI strings are split per language by `scripts/i18n-split.mjs`; the non-English outputs are generated — **do not hand-edit them**; a CI check fails if the split is stale.

## Screenshots — do not edit or commit them by hand
The Screenshots workflow regenerates them on the PR branch and commits them as the
`juju35-screenshots[bot]` GitHub App, so the PR checks re-run on that commit by themselves.
Comparison is exact. They are English, with light/dark twins, neutral/mock data, and never
real family names. **One GIF per distinct animation/state/variant** (not one per repo).
No capture that serves no purpose: every file in `screenshots/` is shown in the README, and the README shows only captures the scripts render — `scripts/check_screenshots.py` (pre-commit hook `screenshots-used`, run in CI) fails otherwise. A capture no longer shown is removed from the screenshot list and deleted; a new one is added to the README with its twin. Tests on `screenshots/` flag only orphan files, never a capture just listed and not rendered yet (the workflow commits it after the first push).

## Cards — UX & rendering
- Check rendering under **WebKit/Safari** (a `subgrid`-at-`:hover` bug has bitten before).
- New card or visual rework: **propose design options to choose from** before implementing.
- Visual editor: a mini-card's editor also exposes the **full-card options its expanded view
  uses** (README marks them "both"); complex options (lists/objects) stay **YAML-only**,
  flagged in the README.

## Vehicle features and fixes — two repos, one behavior
**ha-vehicle-card** and **ha-vehicle-panel** show the same vehicles, and what they both draw must look and behave alike.
Any feature or bug fix on what they share (licence plate, catalogue of cars and picture picker, map of the cars, entity discovery,
status, doors, windows and alarm, charge limit, range and lease figures) made in one of them is carried over to the other **in the same session, without being asked**.

This section is **word for word the same in the two repos**: change it in both or in none. The same sum twice means it is (`main`):
```sh
for r in ha-vehicle-card ha-vehicle-panel; do
  gh api "repos/juju35/$r/contents/CLAUDE.md" -H "Accept: application/vnd.github.raw" | awk '/^## /{p=/^## Vehicle features/} p' | md5sum
done
```

### Where the code is
| | ha-vehicle-card (`src/`, prefix `rn`) | ha-vehicle-panel (`src/vehicle-panel/`, prefix `vp`) |
|---|---|---|
| Licence plate | `french-licence-plate.js` | `plate.js` |
| Catalogue of cars | `catalogue.js` | `catalogue.js` |
| Picture picker | `picture-picker.js` | `picture-picker.js` |
| Map of the cars | `renault-map-card.js` | `atlas.js` |
| Entity discovery | `entity-discovery.js` | `discovery.js` |
| Status, range, level | `illustrated-header.js` | `model.js` |
| Doors, windows, alarm | `openings.js` | `openings.js` |
| Charge limit | `charge-limit.js` | `limit.js` |
| Lease | `lease-tracking.js` | `model.js`, `rich.js` |
| Options | `renault-card-editor.js` (YAML and visual editor) | `views.js` (Settings tab), `VEHICLE_KEYS` in `const.py` |

### What differs on purpose — do not "align" it
| | Where | Why |
|---|---|---|
| `plate_country` takes ISO codes, any other code and `NONE` | ha-vehicle-card | written by hand in YAML; the panel has a list |
| `plate_ev` is `true` / `false` in the card, `"1"` or nothing in the panel | both | the panel keeps its settings as text |
| A car of the catalogue is `model` in the card (`car` still works), `car` in the panel | both | the card follows the other cards; the panel's settings are already saved |
| The charge limit is a block above the action buttons in the card, on the battery bar of the Charging tab in the panel | both | the card has no Charging tab, and its battery tile is too narrow for a slider |
| `show_charge_limit`: the charge target, to read only, on the battery tile | ha-vehicle-card only | a summary with its actions hidden; the panel always shows the limit on the battery bar of its Charging tab |
| `tyre_unit`, `tyre_diagram`, the diagnostics (oil, fluids, 12 V battery), the last update and the choice of the buttons | ha-vehicle-card only | options asked for the card; the panel has its tyre map, in bar, and its Maintenance tab |

A new difference is written here in the PR that makes it; one that is not in this table is a bug.

### How to carry a change over
1. Before coding, look for the same code or the same bug in the other repo (attach or clone `juju35/<repo>` when it is missing), open PRs included.
2. Port what makes sense there, adapted to what the repo has: same option names, defaults, drawings and wording. The code is
   **copied, not shared** (the repos stay independent), with the repo's own prefix.
3. A copied part brings what it relies on: every text it reads, in the 22 languages, its styles, and its tests.
4. A defect found while porting is looked for in the original too, and fixed there.
5. One branch and one PR per repo, each with its own version, CHANGELOG entry, tests, translations and README. The ported PR
   refers to the original issue in full (`juju35/ha-vehicle-panel#49`), so that it is not closed by the wrong repo.
6. Each PR says what was done in the other repo: ported (with its PR), not affected (checked), or not applicable and why.
7. An outside contributor's PR is not asked to do the port: it is done after the merge.

## Conventions
- Prefer YAML over UI configuration; keep configurations minimal; test iteratively.
- Keep `ha-*` repos **independent**: no shared/factored code across repos — duplication is fine.
- English-only README and screenshots; mock/neutral data in any published screenshot.
- Call it the **Marketplace** (Home Assistant 2026.11), not HACS, in docs, issue comments
  and user replies.
- Reply to GitHub issues in the **language of the issue / reporter**, not French by default.
