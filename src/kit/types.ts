import type { Answer } from './answers';

export type Accent = 'blue' | 'teal' | 'yellow' | 'violet' | 'orange' | 'mint' | 'sky' | 'pink';

/** Named colors are defined for light and dark in styles.css as `--c-<name>`. */
export const SERIES_COLORS = ['blue', 'amber', 'slate', 'pink', 'teal', 'coral', 'green', 'violet', 'sand'] as const;
export type SeriesColor = (typeof SERIES_COLORS)[number] | (string & {});

/** `sequence`: one active blank at a time, tap to switch. `any`: in any order. */
export type FillMode = 'sequence' | 'any';

/* Charts */

export interface Series {
  /** Blank id. */
  key: string;
  label: Answer;
  color: SeriesColor;
  values: readonly number[];
}

/**
 * `at` is the x value the label points at. Without `to`, area labels sit inside
 * their band and line labels on the line; with `to: [x, y]` (data coordinates)
 * the label sits there with a leader line.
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
}

export interface AreaChart {
  type: 'area';
  x: readonly number[];
  /** Stacked bottom to top. */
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
  /** Stacked bottom to top; labels form the legend. */
  series: readonly Series[];
  y: Axis;
  xUnit?: string;
}

export interface Slice {
  key: string;
  label: Answer;
  value: number;
  /** 기타: drawn grey, never ranked or blanked by default. */
  other?: boolean;
}

export interface DonutChart {
  type: 'donut';
  /** Text in the hole. */
  center?: string;
  /** Clockwise from 12 o'clock, in textbook order. */
  slices: readonly Slice[];
}

export type ChartSpec = AreaChart | LineChart | BarChart | DonutChart;

/* Cards */

interface CardBase {
  id: string;
  prompt: string;
  hint?: string;
  /** Kept with the data; not shown. */
  source?: string;
}

/** `rank` follows the user's 순서 setting: sequence with 1위/2위 placeholders, or any. */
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

/** Blanks are `[[answer]]` or `[[answer|alias]]`. */
export interface ClozeCard extends CardBase {
  kind: 'cloze';
  text: string;
  fill?: FillMode;
}

export type CardDef = ChartCard | McqCard | TypeCard | FlashCard | ClozeCard;
export type CardKind = CardDef['kind'];

/* Apps */

export interface ChapterDef {
  id: string;
  title: string;
  description?: string;
  cards: readonly CardDef[];
  /** Shuffle cards each session. Default true. */
  shuffle?: boolean;
}

export interface AppDef {
  /** URL segment. Lowercase, dashes. */
  slug: string;
  title: string;
  /** Small label above the title. */
  subject?: string;
  description?: string;
  accent: Accent;
  chapters: readonly ChapterDef[];
  /** Extra accepted spellings: { canonical: [alias, ...] }. */
  aliases?: Readonly<Record<string, readonly string[]>>;
  /** Chart drawn small on the home tile. */
  preview?: ChartSpec;
  /** Home screen order, lower first. */
  order?: number;
  /** Only listed in `pnpm dev`. */
  draft?: boolean;
}

/** A card as authored: `defineApp` assigns `<chapter>-<n>` when `id` is left out. */
export type CardDraft = CardDef extends infer C ? (C extends CardDef ? Omit<C, 'id'> & { id?: string } : never) : never;
export type ChapterDraft = Omit<ChapterDef, 'cards'> & { cards: readonly CardDraft[] };
export type AppDraft = Omit<AppDef, 'chapters'> & { chapters: readonly ChapterDraft[] };

export interface StudySettings {
  /** How rank blanks are filled. */
  rankOrder: 'exact' | 'any';
}
