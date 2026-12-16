/** Content checks for every app, drafts included. defineApp itself rejects bad ids. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { answerText, normalize } from '../kit/answers';
import { typingPlan } from '../kit/cards';
import { chartKeys, topSlices } from '../kit/define';
import { chapterCards, chapterIds, selectionKey } from '../kit/run';
import type { ChartSpec } from '../kit/types';
import { allApps } from './registry';

function seriesLengthsOk(c: ChartSpec): boolean {
  if (c.type === 'donut') return true;
  const n = c.type === 'bar' ? c.categories.length : c.x.length;
  return c.series.every((s) => s.values.length === n && s.values.every(Number.isFinite));
}

describe.each(allApps.map((a) => [a.slug, a] as const))('app %s', (_, app) => {
  for (const ch of app.chapters) {
    it(`chapter ${ch.id}: cards are well formed`, () => {
      expect(ch.cards.length).toBeGreaterThan(0);
      for (const card of ch.cards) {
        if (card.kind === 'chart') {
          const keys = new Set(chartKeys(card.chart));
          for (const b of card.blanks) expect(keys.has(b), `${card.id}: blank ${b}`).toBe(true);
          expect(seriesLengthsOk(card.chart), card.id).toBe(true);
          if (card.chart.type === 'donut') {
            const sum = card.chart.slices.reduce((a, s) => a + s.value, 0);
            expect(Math.abs(sum - 100), `${card.id} sums to ${sum}`).toBeLessThan(0.15);
          }
          // A tie at the cutoff makes "top N" ambiguous.
          if (card.fill === 'rank' && card.chart.type === 'donut') {
            const value = new Map(card.chart.slices.map((s) => [s.key, s.value]));
            const ranked = topSlices(card.chart).map((k) => value.get(k));
            expect(ranked[card.blanks.length - 1], `${card.id} tie at cutoff`).not.toBe(ranked[card.blanks.length]);
          }
        }
        if (card.kind === 'mcq') {
          expect(new Set(card.options).size, `${card.id} duplicate options`).toBe(card.options.length);
          expect(card.options.length).toBeGreaterThanOrEqual(2);
        }
        for (const rankOrder of ['exact', 'any'] as const) {
          const plan = typingPlan(card, { rankOrder });
          if (!plan) continue;
          const forms = plan.blanks.map((b) => normalize(answerText(b.answer)));
          expect(new Set(forms).size, `${card.id}: two blanks share an answer`).toBe(forms.length);
        }
      }
    });
  }
});

describe('font subset', () => {
  it('covers every character in app content (run `pnpm fonts` after adding content)', () => {
    const css = readFileSync('src/fonts.gen.css', 'utf8');
    const range = css.match(/unicode-range: (U\+[^;]+);\n}\s*$/)?.[1] ?? '';
    const ranges = range.split(', ').map((r) => {
      const [a, b] = r.replace('U+', '').split('-');
      return [parseInt(a, 16), parseInt(b ?? a, 16)] as const;
    });
    const covered = (cp: number) => ranges.some(([a, b]) => cp >= a && cp <= b);
    const text = JSON.stringify(allApps);
    const missing = [...new Set(text)].filter((ch) => ch.codePointAt(0)! >= 0xac00 && !covered(ch.codePointAt(0)!));
    expect(missing.join('')).toBe('');
  });
});

describe('chapter selection', () => {
  const app = allApps.find((a) => a.slug === 'energy')!;
  it('parses all, one id, and ids joined into one segment', () => {
    expect(chapterIds(app, 'all')).toEqual(app.chapters.map((c) => c.id));
    expect(chapterIds(app, 'coal')).toEqual(['coal']);
    expect(chapterIds(app, selectionKey(['coal', 'oil']))).toEqual(['coal', 'oil']);
    expect(chapterIds(app, selectionKey(['coal', 'nope']))).toBeNull();
    expect(chapterIds(app, selectionKey(['coal', 'coal']))).toBeNull();
    const n = (id: string) => app.chapters.find((c) => c.id === id)!.cards.length;
    expect(chapterCards(app, selectionKey(['coal', 'oil']))).toHaveLength(n('coal') + n('oil'));
  });
});
