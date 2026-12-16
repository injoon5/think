# think

Mini apps for memorizing things (charts, rankings, facts), hosted at
https://think.ij5.dev. Solid 2 + Vite + Tailwind v4, deployed as static assets
on Cloudflare Workers. No accounts: progress lives in localStorage.

## Commands

| Command          | What it does                                                         |
| ---------------- | -------------------------------------------------------------------- |
| `pnpm dev`       | Dev server on :3000. Draft apps show on the home screen only here.   |
| `pnpm test`      | Vitest: typing engine, session queue, and every app's content.       |
| `pnpm typecheck` | `tsc --noEmit`.                                                      |
| `pnpm lint`      | oxlint (Solid 2 rules).                                              |
| `pnpm fonts`     | Re-subset the Allo KR font to the characters used in `src/`.         |
| `pnpm build`     | `pnpm fonts`, `vite build` (output in `dist/client`), then `scripts/og.mjs` (link previews). |
| `pnpm run deploy` | Build and `wrangler deploy` (config in `wrangler.jsonc`). Plain `pnpm deploy` is pnpm's own command. |

Open `/preview/<slug>` in dev to see every card of an app at once, with
blanks empty or filled. Check new charts there for label overlaps.

Link previews: `/og` and `/og/<slug>` draw the 1200x630 images with the
app's own components (`src/OgCard.tsx`). After `vite build`,
`scripts/og.mjs` screenshots them with Playwright into `dist/client/og*.png`
and writes `<slug>.html` and `<slug>/<chapter>.html`, copies of the shell
with that page's title and og tags. It needs Chromium once:
`pnpm exec playwright install chromium-headless-shell`.

## Adding a mini app

One typed module per app: `src/apps/<slug>/index.ts` with a default export
from `defineApp`. The registry picks it up by glob; nothing else to wire.
Copy `src/apps/kit-demo/index.ts` (one card of every kind) as a starting point.

```ts
import { card, defineApp, donut } from '../../kit';

export default defineApp({
  slug: 'energy', // URL segment; not "preview" or "og"
  subject: '통합사회2', // small label above the title
  title: '에너지 자원',
  accent: 'blue', // blue | teal | mint | sky | violet | pink | orange | yellow
  chapters: [
    {
      id: 'coal', // URL segment, unique in the app; not "all", no "+"
      title: '석탄',
      cards: [
        card.rank({ prompt: '석탄 생산량', source: 'EI, 2023년', chart: donut('생산량', [['중국', 51.9], ['인도', 9.3], ['기타', 38.8]]) }),
      ],
    },
  ],
});
```

Card builders (`card.*`, ids are assigned as `<chapter>-<n>` unless given):

| Builder      | The learner…                                       | Key fields                                                     |
| ------------ | -------------------------------------------------- | -------------------------------------------------------------- |
| `card.rank`  | types the top N slices of a donut                  | `chart` (donut), `top` (default 3). Order follows the setting. |
| `card.chart` | types chart labels into blanks                     | `chart`, `blanks` (series/slice keys; default all), `fill`     |
| `card.mcq`   | picks one option (keys 1-9 work)                   | `options`, `answer` (index or option text), optional `chart`   |
| `card.type`  | types one answer                                   | `answer`, optional `chart`                                     |
| `card.cloze` | fills `[[answer]]` or `[[answer\|alias]]` blanks   | `text`                                                         |
| `card.flash` | flips a card and grades themself                   | `back`, `detail`                                               |

Every card takes `prompt`, optional `hint` and `source` (kept with the data; not shown on the card).

### Answers and aliases

An answer is a string or `{ text, aliases }`. Matching ignores spacing,
punctuation and case. Common Korean aliases (호주/오스트레일리아, 사우디/사우디아라비아,
남아공, 재생 에너지/신재생 …) are in `GLOBAL_ALIASES` (`src/kit/answers.ts`); add
app-wide ones with `aliases` on `defineApp`.

Avoid an alias that is a prefix of another answer in the same app (러시아 vs
러시아연방): the input waits ~650 ms before accepting a prefix, which feels slow.

Typing is checked on every keystroke: a correct answer is accepted at once and
the next blank (or card) opens by itself. Don't add a submit step.

### Charts

Specs are plain data (`src/kit/types.ts`):

- `donut(center, [[label, value], …])`: slices clockwise from 12 o'clock;
  a slice labelled 기타 is drawn grey. The layout places and spreads labels
  itself, inside a slice only when the name fits.
- `AreaChart` / `LineChart`: `x` years, `series` (bottom → top for area),
  `y: { max, step, unit }`, `xTicks`, `xUnit`. Place each series label with
  `labels[key] = { at: x, to?: [x, y] }`; `to` draws a leader line to a
  point on the series (use it for thin series, and put the label in empty space).
- `BarChart`: stacked bars with a legend underneath; blanks are legend entries.
- Series colors are names (`blue`, `amber`, `slate`, `pink`, `teal`, `coral`,
  `green`, `violet`, `sand`), defined for light and dark in `src/styles.css`.

Keep charts the shape of the source figure (same chart type, order and
labels), drawn in the app's colors.

### Writing Korean copy

Prompts, hints, labels and feedback follow these rules:

- Instructions are imperative 해요체: `빈칸을 채우세요`, `탭해서 입력하세요`.
- One name per thing: a card is 카드, a set of cards is 챕터, revealing an answer is 정답 보기.
- Say what happened or what to do next, not how it feels: `처음에 맞힌 카드 3 / 4`, not `잘했어요!`.
- No middot (`·`) or en dash as separators. Use a comma (`EI, 2023년`) and a hyphen for ranges (`2000-2021년`). A middot inside a term (`태양광·태양열`) stays.
- Straight quotes (`'일본'`), and particles that fit the word: `josa(word, '이', '가')` from the kit.
- Quiz prompts may be questions. Titles and labels are not rhetorical questions.

### Before you finish

1. `pnpm test`: checks ids, answers, chart keys, and that every Hangul
   character in app content is in the subset font (run `pnpm fonts` if not).
2. `pnpm typecheck` and `pnpm lint`.
3. Look at `/preview/<slug>` at phone width in light and dark.

## Layout of `src/`

- `kit/`: the toolkit. `define.ts` (builders, route rules), `types.ts`,
  `answers.ts`, `typing.ts` (typing engine), `session.ts` (queue, retries,
  score), `run.ts` (chapter selection, scoring), `store.ts` (localStorage),
  `charts/`, `cards/` (one entry per kind: view, tag, answers, blanks), `ui/`
  (Player, Summary, Slot, Camera, keyboard, `start.ts` for starting a run
  from a tap).
- `apps/`: one folder per mini app.
- `routes/`: `/` home, `/:app` chapter list, `/:app/:chapter` player
  (`all` plays every chapter), `/preview/:app`, `/og` and `/og/:app`
  (link preview images, build only).

The answer input is one hidden `<input>` for the whole app
(`kit/ui/keyboard.tsx`) that is never unmounted, so the phone keyboard stays
up between cards. Focus it synchronously inside tap handlers (`prepareRun`,
`focusAnswerInput`); focusing later (after `await`, in an effect) won't open
the keyboard on iOS.

---

<!-- BEGIN solid-2.0-primer -->
<!-- Generated by scripts/sync-agent-files.mjs from agents/solid-2.0-primer.md. Edit the primer and re-run; edits inside this block are overwritten. -->

<!-- Source of truth: packages/solid/skills/solid-2.0/SKILL.md in solidjs/solid (branch next). Copied here, minus its frontmatter, so templates carry it without a network; keep the two in step. -->

# Solid 2.0 for agents

Solid is not React, and 2.0 is not 1.x. Pattern-matching from either is the
dominant bug source. Every name below is a `solid-js` export unless noted;
DOM APIs (`render`, `hydrate`, `Portal`, `dynamic`) are in `@solidjs/web`.

## Three rules

1. **Props are read, not destructured; pass values, not accessors.**
   - Wrong: `function C({ name }) {}` and `<C value={count} />`
   - Right: `function C(props) { return <p>{props.name}</p>; }` and `<C value={count()} />`
2. **`createEffect` takes two functions: compute (tracks), then apply (side effects).**
   - Wrong: `createEffect(() => { el.title = count(); });`
   - Right: `createEffect(() => count(), v => { el.title = v; });`
3. **Stores are written through the draft.**
   - Wrong: `setStore("user", "name", "B")` or `setStore(produce(s => ...))`
   - Right: `setStore(s => { s.user.name = "B"; });`

## 1.x → 2.0 corrections

Nothing in the left column exists in 2.0.

| Wrong (1.x)                                    | Right (2.0)                                                       |
| ---------------------------------------------- | ----------------------------------------------------------------- |
| `import { createStore } from "solid-js/store"` | `import { createStore } from "solid-js"`                          |
| `import { render } from "solid-js/web"`        | `import { render } from "@solidjs/web"`                           |
| `"jsxImportSource": "solid-js"`                | `"jsxImportSource": "@solidjs/web"`                               |
| `createEffect(fn)` (one argument)              | `createEffect(compute, apply)`                                    |
| `onMount(fn)`                                  | `onSettled(() => { setup(); return cleanup; })`                   |
| `createEffect(on(dep, fn))`                    | `createEffect(() => dep(), v => fn(v))`                           |
| `const [d] = createResource(id, fetchX)`       | `const d = createMemo(() => fetchX(id()))` under `<Loading>`      |
| `d.loading` / `d.error`                        | `<Loading>` or `isPending(() => d())` / `<Errored>`               |
| `refetch()`                                    | `refresh(d)` (`affects(d); refresh(d)` to read as pending)        |
| `<Suspense>` / `<SuspenseList>`                | `<Loading>` / `<Reveal>`                                          |
| `<ErrorBoundary>`                              | `<Errored fallback={(err, reset) => ...}>` (heals automatically)  |
| `<Index each={xs}>`                            | `<For each={xs} keyed={false}>`                                   |
| `batch(fn)`                                    | not needed: updates batch per microtask; `flush()` applies now    |
| `startTransition` / `useTransition`            | built-in transitions: `action(...)`, `isPending`, optimistic APIs |
| `createComputed`                               | `createMemo`, split `createEffect`, or `createSignal(fn)`         |
| `mergeProps` / `splitProps` / `unwrap`         | `merge` / `omit` / `snapshot`                                     |
| `produce`, `createMutable`, `modifyMutable`    | draft setters are the default in `createStore`                    |
| `createSelector`                               | `createProjection` (or `createStore(fn)`)                         |
| `<Ctx.Provider value={v}>`                     | `<Ctx value={v}>`                                                 |
| `classList={{ a: x() }}`                       | `class={{ a: x() }}` or `class={["base", { a: x() }]}`            |
| `use:dir={x}` / `attr:` / `on:` / `tabIndex`   | `ref={dir(x)}` / plain attributes / `onClick` / `tabindex`        |
| `onError` / `catchError`                       | `<Errored>` or `createEffect(c, { effect, error })`               |
| `from(source)` / `observable`                  | return an AsyncIterable from a computation                        |

Also:

- Reads lag writes: `setX(1); x()` still returns the old value until the
  microtask or `flush()`. In tests, `flush()` before asserting.
- No writes inside a memo, effect compute, or component body (dev throws).
  Write from event handlers, `onSettled`, or actions.
- No reactive reads at the top of a component body; read in JSX, a memo, an
  effect's compute, or hand a hook an accessor (`useThing(() => props.id)`;
  JSX props still take values). Flow callbacks (`<For>`, `<Show>`,
  `<Match>`) are owners, not tracking scopes: read their accessor arguments
  in JSX, not at the top.
- Never use `untrack` to silence `STRICT_READ_UNTRACKED`: the value still
  goes stale, and the warning was the only sign. Move the read instead (see
  that code's section in the diagnostics skill). Hooks and adapters take
  accessors and read them inside their own memos and effects.
- `<For>`: default gives a raw item and an index accessor; `keyed={false}`
  gives an item accessor and a plain number. `<Repeat>`: `i` is a number.
- `onClick={cond() ? a : b}` binds once; decide inside a stable handler.

## Primitives to reach for

| Primitive                                                          | Use                                                                                     |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `createSignal(0)` / `createSignal(() => fetchUser(id()))`          | plain signal / writable derived value, sync or async; read by calling it                |
| `createMemo(() => fetchX(id()))`                                   | read-only derived value; a Promise result is pending until it lands                     |
| `createProjection(async () => api.list(), [], { key: "id" })`      | read-only derived store with keyed reconciliation                                       |
| `createOptimisticStore(() => api.list(), [])`                      | store whose optimistic writes revert when the transition settles                        |
| `action(function* (x) { write(); yield api.put(x); refresh(d); })` | mutation with transition coordination; optimistic writes go inside                      |
| `until(() => confirmed(), { timeout })`                            | Promise that resolves when a predicate turns truthy; `yield` it in an action            |
| `isPending(() => d())`                                             | true while a change to `d` is in flight (input changed or `affects()` declared)         |
| `latest(d)`                                                        | peek at the in-flight value during a transition                                         |
| `refresh(d)`                                                       | re-ask the source after a server write; quiet unless preceded by `affects(d)`           |
| `<Loading on={id()}>` `<Errored>` `<Reveal>` `<Repeat>` `<For>`    | async boundary (`on` re-arms it), error boundary, sibling order, range list, keyed list |

## Pointers

- Full reference: `node_modules/solid-js/CHEATSHEET.md`; the same text is
  the `solid-2.0-cheatsheet` skill in `node_modules/solid-js/skills/`.
- Diagnostics: dev builds print `[CODE] message` plus an `in <App> › …`
  owner line. The first report of each code ends with a footer naming
  `node_modules/solid-js/skills/reactivity-diagnostics/SKILL.md`, one section
  per code (`STRICT_READ_UNTRACKED`, `REACTIVE_WRITE_IN_OWNED_SCOPE`,
  `LOADING_ON_OUTSIDE_HOLD`, …). Fix the cause; never suppress a code.
- Evidence loops: `node_modules/@solidjs/diagnostics/skills/agent-loops/SKILL.md`
  (`captureArtifact`). With `@solidjs/vite-plugin`'s `diagnostics` option the
  dev server answers `POST /__solid/diagnostics` (`begin`, `active`, `whyDidRun`,
  `costs`, `end`).
- Lint: `eslint-plugin-solid`, config `v2`
  (`import solid from "eslint-plugin-solid/configs/v2"`) or `v2-strict`.
- Docs: https://v2.solidjs.com (Solid 2.0 docs; `/llms.txt` and
  `/llms-full.txt` for agents). Migration guide: `documentation/solid-2.0/MIGRATION.md`
  in the repository.

<!-- END solid-2.0-primer -->
