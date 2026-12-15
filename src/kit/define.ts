/**
 * Builders for authoring mini apps. Every builder returns plain data, so an app
 * module is just `export default defineApp({...})`. See AGENTS.md for examples.
 */
import { type Answer, answerText } from './answers';
import type {
  AppDef,
  BarChart,
  CardDef,
  ChapterDef,
  ChartCard,
  ChartSpec,
  ClozeCard,
  DonutChart,
  FlashCard,
  McqCard,
  Slice,
  TypeCard,
} from './types';

/** Builder input: the card minus `kind`, with an optional id (defaults to "<chapter>-<n>"). */
type Without<T, K extends keyof T> = Omit<T, K | 'id'> & { id?: string };

export function defineApp(app: AppDef): AppDef {
  const seen = new Set<string>();
  const chapters = app.chapters.map((ch) => {
    if (seen.has(ch.id)) throw new Error(`[${app.slug}] duplicate chapter id "${ch.id}"`);
    seen.add(ch.id);
    const ids = new Set<string>();
    const cards = ch.cards.map((c, i) => {
      const id = c.id || `${ch.id}-${i + 1}`;
      if (ids.has(id)) throw new Error(`[${app.slug}/${ch.id}] duplicate card id "${id}"`);
      ids.add(id);
      return { ...c, id };
    });
    return { ...ch, cards };
  });
  return { ...app, chapters };
}

export function chapter(ch: ChapterDef): ChapterDef {
  return ch;
}

/** Keys of the `n` largest non-"기타" slices, largest first. */
export function topSlices(chart: DonutChart, n: number): string[] {
  return [...chart.slices]
    .filter((s) => !s.other)
    .sort((a, b) => b.value - a.value)
    .slice(0, n)
    .map((s) => s.key);
}

/**
 * Donut from a compact list, in textbook (clockwise) order. A label of "기타"
 * is marked as `other`. Keys default to the label text.
 *   donut('생산량', [['중국', 51.9], ['인도', 9.3], ['기타', 11.8]])
 */
export function donut(
  center: string | undefined,
  rows: readonly (readonly [Answer, number])[],
  extra: Partial<Omit<DonutChart, 'type' | 'slices' | 'center'>> = {},
): DonutChart {
  const slices: Slice[] = rows.map(([label, value]) => {
    const text = answerText(label);
    return { key: text, label, value, other: text === '기타' || undefined };
  });
  return { type: 'donut', center, slices, ...extra };
}

export const card = {
  /** Chart with blanked labels. `blanks` defaults to every series/slice. */
  chart(def: Without<ChartCard, 'kind' | 'blanks' | 'fill'> & { blanks?: readonly string[]; fill?: ChartCard['fill'] }): CardDef {
    return {
      kind: 'chart',
      fill: 'sequence',
      ...def,
      id: def.id ?? '',
      blanks: def.blanks ?? chartKeys(def.chart),
    };
  },

  /** Donut where the top `top` slices (default 3) are blanked and ranked. Follows the user's 순위 setting. */
  rank(def: Without<ChartCard, 'kind' | 'blanks' | 'fill' | 'chart'> & { chart: DonutChart; top?: number }): CardDef {
    const { top = 3, ...rest } = def;
    return { kind: 'chart', fill: 'rank', ...rest, id: def.id ?? '', blanks: topSlices(def.chart, top) };
  },

  /** Multiple choice. `answer` may be the index or the option text. */
  mcq(def: Without<McqCard, 'kind' | 'answer'> & { answer: number | string }): CardDef {
    const answer = typeof def.answer === 'number' ? def.answer : def.options.indexOf(def.answer);
    if (answer < 0 || answer >= def.options.length) throw new Error(`mcq "${def.prompt}": answer not in options`);
    return { kind: 'mcq', ...def, id: def.id ?? '', answer };
  },

  /** Free-text answer. */
  type(def: Without<TypeCard, 'kind'>): CardDef {
    return { kind: 'type', ...def, id: def.id ?? '' };
  },

  /** Front/back flashcard with self-check (swipe right = 알았어요). */
  flash(def: Without<FlashCard, 'kind'>): CardDef {
    return { kind: 'flash', ...def, id: def.id ?? '' };
  },

  /** Inline blanks: "[[증기 기관]]", aliases after a bar: "[[오스트레일리아|호주]]". */
  cloze(def: Without<ClozeCard, 'kind'>): CardDef {
    return { kind: 'cloze', ...def, id: def.id ?? '' };
  },
};

export function chartKeys(chart: ChartSpec): string[] {
  if (chart.type === 'donut') return chart.slices.filter((s) => !s.other).map((s) => s.key);
  return (chart as BarChart).series.map((s) => s.key);
}

/** Parse cloze markup into text and blank segments. */
export type ClozePart = { text: string } | { blank: string; answer: Answer };
export function parseCloze(text: string): ClozePart[] {
  const parts: ClozePart[] = [];
  const re = /\[\[([^\]]+)\]\]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    const [canonical, ...aliases] = m[1].split('|').map((s) => s.trim());
    parts.push({ blank: `b${++n}`, answer: aliases.length ? { text: canonical, aliases } : canonical });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}
