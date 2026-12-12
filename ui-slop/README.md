# ui-slop

One shared check for the tells of generated UI, used by every Soilytix repo with a UI. Zero
dependencies, Node 20 or newer, run from a repo root over its tracked files.

```sh
node check.mjs            # every tracked file
node check.mjs --strict   # heuristic warnings fail too
node check.mjs src/a.tsx  # only these files
```

Errors exit 1. Warnings are reported and pass unless `--strict`. Under GitHub Actions each finding is
an annotation on the line. Every finding prints its fix.

## Rules

| Rule | Level | Catches | Fix |
|---|---|---|---|
| `fingernail-border` | error | one-sided borders wider than 1px, in an accent colour, toggled by state, or on a rounded surface; inset `box-shadow`/`boxShadow`/`shadow-[inset_…]` offset on one axis with no blur or spread (except a 1px white/black/grey bevel) (CSS, inline styles, JSX, Tailwind) | state is a fill (a surface a step above hover) or text weight, never an ink ring; a light hairline ring only in dark mode; a single side is only a 1px neutral hairline border divider |
| `fingernail-pseudo` | warning | an absolutely positioned `::before`/`::after` pinned to one edge, 2–6px thick, with a background (not loading/progress) | state is a fill or text weight; drop the edge bar |
| `purple-gradient` | error | gradients with a purple, indigo, violet or fuchsia stop (Tailwind `from-/via-/to-`, CSS `*-gradient()` by name, token or hue), aurora backgrounds | the design system's flat brand or neutral colour |
| `decorative-pulse` | error | `animate-pulse`/`animate-ping` and CSS `pulse`/`ping`/`blink`/`glow`/`breathe` animations outside skeleton, loading or progress contexts | real state as static text, or nothing |
| `emoji-ui` | error | emoji in JSX/HTML text and string literals in markup files | text, or one icon from the project's set |
| `performative-copy` | error | seamless, supercharge, effortless, blazing, elevate, revolutionize, next-level, game-changer, cutting-edge, unleash, turbocharge, best-in-class, world-class, "unlock the power/potential/insights…" in user-visible strings and site content | the plain claim |
| `mono-eyebrow` | warning | `font-mono` + `uppercase` + wide tracking (or the CSS equivalent) | delete the eyebrow; the heading carries itself |
| `pill-tab` | warning | an `absolute`, negatively offset, `rounded-full` label inside a `relative` rounded bordered card | put the label inside the card, or drop it |
| `card-inception` | warning | a rounded bordered card whose first child is another one | one surface: rows, dividers or a table |
| `escape-hatch` | error | a `ui-slop-ok` marker without a reason | give the reason |

Context leakage, the tasteful-AI default look, icon over-decoration and identical card grids need
judgement; the AI review workflow covers them.

Skipped: `node_modules`, build output, minified files, tests and stories. Markdown counts only under
`src/`, `content/`, `pages/` or `posts/` (site content, not READMEs). Comments are not copy.

## Escape hatch

A deliberate exception carries a reason on the line or the line above:

```tsx
{/* ui-slop-ok: purple-gradient — partner logo, colours fixed by their brand guidelines */}
```

`ui-slop-ok: all — <reason>` covers every rule on that line. For bundled third-party files only
(exported prototypes, vendored widgets), list globs in `.ui-slop.json` at the repo root:

```json
{ "ignore": ["apps/hub/demos/straterra-prototype/**"] }
```

## Adopt

Add `.github/workflows/ui-slop.yml` to the repo:

```yaml
name: ui-slop
on:
  pull_request:
  push:
    branches: [main]
jobs:
  check:
    uses: Soilytix/.github/.github/workflows/ui-slop.yml@ui-slop-v2
  review:
    if: github.event_name == 'pull_request'
    uses: Soilytix/.github/.github/workflows/ui-slop-review.yml@ui-slop-v2
    permissions:
      contents: read
      pull-requests: write
    secrets:
      ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
```

`check` accepts `strict: true`. `review` posts one comment per run on PRs that touch UI files, and
skips cleanly without the secret. Locally or in a pre-commit hook:

```sh
node <path-to>/Soilytix/.github/ui-slop/check.mjs
```

## Change the checker

Add a `<rule>.bad.*` and `<rule>.clean.*` fixture under `test/fixtures/`, then
`node --test ui-slop/test/`. Release by moving to a new tag (`ui-slop-v3`); callers pin the tag.
