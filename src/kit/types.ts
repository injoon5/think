import type { Answer } from './answers';
import type { FillMode } from './typing';

/* ------------------------------------------------------------------------ */
/* Colors                                                                    */
/* ------------------------------------------------------------------------ */

/** App accent. Drives buttons, the progress bar, active blanks and tinted icons. */
export type Accent = 'blue' | 'teal' | 'yellow' | 'violet' | 'orange' | 'mint' | 'sky' | 'pink';

/** Named series colors (theme-aware CSS variables `--c-<name>`), or any CSS color. */
export type SeriesColor = 'blue' | 'amber' | 'slate' | 'pink' | 'teal' | 'coral' | 'green' | 'violet' | 'sand' | (string & {});

/* ------------------------------------------------------------------------ */
/* Charts (plain data; rendered by src/kit/charts)                           */
/* ------------------------------------------------------------------------ */

export interface Series {
  /** Stable id, used as the blank id. Defaults to the label text. */
  key: string;
  /** What the label says, and the answer when it is blanked. */
  label: Answer;
  color: SeriesColor;
  values: readonly number[];
}

/**
 * Where a series label sits. `at` is the x value the label points at.
 * Without `to`, area labels sit inside their band and line labels sit on the line.
 * With `to: [x, y]` (data coordinates), the label is placed there with a leader line.
 */
export interface LabelPos {
  at: number;
  to?: readonly [number, number];
}

export interface Axis {
  max: number;
  step: number;
  /** Shown above the axis, e.g. "(엑사줄)". */
  unit?: string;
  /** Format tick values; default is the number itself. */
  suffix?: string;
}

export interface AreaChart {
  type: 'area';
  /** x values (years), ascending. */
  x: readonly number[];
  /** Stacked bottom → top. */
  series: readonly Series[];
  y: Axis;
  xTicks?: readonly number[];
  xUnit?: string;
  labels?: Readonly<Record<string, LabelPos>>;
}

export interface LineChart {
  type: 'line';
  x: readonly number[];
  series: readonly Series[];
  y: Axis;
  xTicks?: readonly number[];
  xUnit?: string;
  labels?: Readonly<Record<string, LabelPos>>;
}

export interface BarChart {
  type: 'bar';
  categories: readonly (string | number)[];
  /** Stacked bottom → top. Labels are shown as a legend under the chart. */
  series: readonly Series[];
  y: Axis;
  xUnit?: string;
}

export interface Slice {
  key: string;
  label: Answer;
  value: number;
  /** "기타": drawn dotted, never ranked. */
  other?: boolean;
}

export interface DonutChart {
  type: 'donut';
  /** Text in the hole, e.g. "생산량". */
  center?: string;
  /** Clockwise from 12 o'clock, in textbook order. */
  slices: readonly Slice[];
  /** Show slice values (%). Default true. */
  values?: boolean;
  unit?: string;
}

export type ChartSpec = AreaChart | LineChart | BarChart | DonutChart;

/* ------------------------------------------------------------------------ */
/* Cards                                                                     */
/* ------------------------------------------------------------------------ */

interface CardBase {
  id: string;
  /** Main question line. */
  prompt: string;
  /** Smaller line under the prompt. */
  hint?: string;
  /** Source caption under the visual, e.g. "2023년 · EI". */
  source?: string;
}

/**
 * A chart with some labels blanked.
 * fill: "sequence" = one active blank at a time (tap to switch);
 *       "any" = type the blanks in any order;
 *       "rank" = follows the user's 순위 setting (sequence with 1위/2위 placeholders, or any).
 */
export interface ChartCard extends CardBase {
  kind: 'chart';
  chart: ChartSpec;
  blanks: readonly string[];
  fill: FillMode | 'rank';
}

export interface McqCard extends CardBase {
  kind: 'mcq';
  options: readonly string[];
  /** Index into options. */
  answer: number;
  /** Optional visual above the options. */
  chart?: ChartSpec;
}

export interface TypeCard extends CardBase {
  kind: 'type';
  answer: Answer;
  chart?: ChartSpec;
}

export interface FlashCard extends CardBase {
  kind: 'flash';
  back: string;
  detail?: string;
}

/** Text with inline blanks: "산업 혁명 시기부터 [[증기 기관]]의 연료로 이용". Aliases: [[호주|오스트레일리아]]... first is canonical. */
export interface ClozeCard extends CardBase {
  kind: 'cloze';
  text: string;
  fill?: FillMode;
}

export type CardDef = ChartCard | McqCard | TypeCard | FlashCard | ClozeCard;
export type CardKind = CardDef['kind'];

/* ------------------------------------------------------------------------ */
/* Apps                                                                      */
/* ------------------------------------------------------------------------ */

export interface ChapterDef {
  id: string;
  title: string;
  description?: string;
  cards: readonly CardDef[];
  /** Shuffle cards each session. Default true. */
  shuffle?: boolean;
}

export interface AppDef {
  /** URL segment: think.ij5.dev/<slug>. Lowercase, dashes. */
  slug: string;
  title: string;
  /** Small label above the title, e.g. "통합사회2". */
  subject?: string;
  description?: string;
  accent: Accent;
  chapters: readonly ChapterDef[];
  /** Extra accepted spellings for this app: { canonical: [alias, ...] }. */
  aliases?: Readonly<Record<string, readonly string[]>>;
  /** Chart drawn small on the home tile. */
  preview?: ChartSpec;
  /** Sort order on the home screen (lower first). */
  order?: number;
  /** Only listed in `pnpm dev`. */
  draft?: boolean;
}

/** User settings that cards can depend on. */
export interface StudySettings {
  /** How "rank" blanks are filled. */
  rankOrder: 'exact' | 'any';
}
