/** Builders for authoring mini apps. Every builder returns plain data. */
import { type Answer, answerText } from './answers';
import type {
  AppDef,
  AppDraft,
  CardDef,
  CardDraft,
  ChartCard,
  ChartSpec,
  ClozeCard,
  DonutChart,
  FlashCard,
  McqCard,
  Slice,
  TypeCard,
} from './types';

type Input<T, Optional extends keyof T = never> = Omit<T, 'kind' | 'id' | Optional> & { id?: string } & Partial<Pick<T, Optional>>;

/** The route segment that plays every chapter. */
export const ALL = 'all';
/** Joins chapter ids into one route segment: `/energy/coal+oil`. */
export const SEP = '+';

export function defineApp(app: AppDraft): AppDef {
  // `/preview/<app>` and `/og/<app>` are routes of their own.
  if (!/^[a-z0-9-]+$/.test(app.slug) || app.slug === 'preview' || app.slug === 'og') throw new Error(`bad app slug "${app.slug}"`);
  const seen = new Set<string>();
  const chapters = app.chapters.map((ch) => {
    if (ch.id === ALL || ch.id.includes(SEP)) throw new Error(`[${app.slug}] chapter id "${ch.id}" is reserved in URLs`);
    if (seen.has(ch.id)) throw new Error(`[${app.slug}] duplicate chapter id "${ch.id}"`);
    seen.add(ch.id);
    const ids = new Set<string>();
    const cards = ch.cards.map((c, i) => {
      const id = c.id ?? `${ch.id}-${i + 1}`;
      if (ids.has(id)) throw new Error(`[${app.slug}/${ch.id}] duplicate card id "${id}"`);
      ids.add(id);
      return { ...c, id };
    });
    return { ...ch, cards };
  });
  return { ...app, chapters };
}

/** A rank card follows the user's 순서 setting. */
export const isRank = (card: CardDef): card is ChartCard => card.kind === 'chart' && card.fill === 'rank';

/** Labelled parts of a chart: donut slices or series, in drawing order. */
export function chartEntries(chart: ChartSpec): readonly { key: string; label: Answer; other?: boolean }[] {
  return chart.type === 'donut' ? chart.slices : chart.series;
}

/** Keys a chart card blanks by default: everything but 기타. */
export function chartKeys(chart: ChartSpec): string[] {
  return chartEntries(chart)
    .filter((e) => !e.other)
    .map((e) => e.key);
}

/** Keys of the `n` largest slices other than 기타, largest first. */
export function topSlices(chart: DonutChart, n = Infinity): string[] {
  return chart.slices
    .filter((s) => !s.other)
    .sort((a, b) => b.value - a.value)
    .slice(0, n)
    .map((s) => s.key);
}

/**
 * Donut from rows in textbook (clockwise) order. A row labelled 기타 is
 * marked `other`. Keys are the label text.
 */
export function donut(center: string | undefined, rows: readonly (readonly [Answer, number])[]): DonutChart {
  const slices: Slice[] = rows.map(([label, value]) => {
    const text = answerText(label);
    return { key: text, label, value, other: text === '기타' || undefined };
  });
  return { type: 'donut', center, slices };
}

export const card = {
  chart(def: Input<ChartCard, 'blanks' | 'fill'>): CardDraft {
    return { kind: 'chart', fill: 'sequence', ...def, blanks: def.blanks ?? chartKeys(def.chart) };
  },

  rank(def: Omit<Input<ChartCard>, 'blanks' | 'fill' | 'chart'> & { chart: DonutChart; top?: number }): CardDraft {
    const { top = 3, ...rest } = def;
    return { kind: 'chart', ...rest, fill: 'rank', blanks: topSlices(def.chart, top) };
  },

  /** `answer` is the index or the option text. */
  mcq(def: Omit<Input<McqCard>, 'answer'> & { answer: number | string }): CardDraft {
    const answer = typeof def.answer === 'number' ? def.answer : def.options.indexOf(def.answer);
    if (answer < 0 || answer >= def.options.length) throw new Error(`mcq "${def.prompt}": answer not in options`);
    return { kind: 'mcq', ...def, answer };
  },

  type(def: Input<TypeCard>): CardDraft {
    return { kind: 'type', ...def };
  },

  flash(def: Input<FlashCard>): CardDraft {
    return { kind: 'flash', ...def };
  },

  cloze(def: Input<ClozeCard>): CardDraft {
    return { kind: 'cloze', ...def };
  },
};

export type ClozePart = { text: string } | { blank: string; answer: Answer };

export function parseCloze(text: string): ClozePart[] {
  const parts: ClozePart[] = [];
  const re = /\[\[([^\]]+)\]\]/g;
  let last = 0;
  let n = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    const [canonical, ...aliases] = m[1].split('|').map((s) => s.trim());
    parts.push({ blank: `b${++n}`, answer: aliases.length ? { text: canonical, aliases } : canonical });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}
