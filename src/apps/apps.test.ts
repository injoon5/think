/** Content checks that run for every app, so an agent-written app can't ship broken data. */
import { describe, expect, it } from 'vitest';
import { chapterCards, chapterIds, selectionKey } from '../kit/run';
import { readFileSync } from 'node:fs';
import { kinds, typingPlan } from '../kit/cards';
import { answerText, normalize } from '../kit/answers';
import { chartKeys } from '../kit/define';
import type { AppDef, ChartSpec } from '../kit/types';

const modules = import.meta.glob<{ default: AppDef }>('./*/index.ts', { eager: true });
const apps = Object.values(modules).map((m) => m.default);

function seriesLengthsOk(c: ChartSpec): boolean {
  if (c.type === 'donut') return true;
  const n = c.type === 'bar' ? c.categories.length : c.x.length;
  return c.series.every((s) => s.values.length === n && s.values.every(Number.isFinite));
}

describe.each(apps.map((a) => [a.slug, a] as const))('app %s', (_, app) => {
  it('has a valid slug and unique ids', () => {
    expect(app.slug).toMatch(/^[a-z0-9-]+$/);
    expect(app.slug).not.toBe('all');
    // /preview/:app is a route of its own.
    expect(app.slug).not.toBe('preview');
  });

  for (const ch of app.chapters) {
    it(`chapter ${ch.id}: cards are well formed`, () => {
      expect(ch.cards.length).toBeGreaterThan(0);
      for (const card of ch.cards) {
        expect(kinds[card.kind], card.id).toBeTruthy();
        if (card.kind === 'chart') {
          const keys = new Set(chartKeys(card.chart));
          for (const b of card.blanks) expect(keys.has(b), `${card.id}: blank ${b}`).toBe(true);
          expect(seriesLengthsOk(card.chart), card.id).toBe(true);
          if (card.chart.type === 'donut') {
            const sum = card.chart.slices.reduce((a, s) => a + s.value, 0);
            expect(Math.abs(sum - 100), `${card.id} sums to ${sum}`).toBeLessThan(0.15);
          }
          // Rank blanks must not tie with the next slice, or "top 3" is ambiguous.
          if (card.fill === 'rank' && card.chart.type === 'donut') {
            const sorted = card.chart.slices.filter((s) => !s.other).map((s) => s.value).sort((a, b) => b - a);
            expect(sorted[card.blanks.length - 1], `${card.id} tie at cutoff`).not.toBe(sorted[card.blanks.length]);
          }
        }
        if (card.kind === 'mcq') {
          expect(new Set(card.options).size, `${card.id} duplicate options`).toBe(card.options.length);
          expect(card.options.length).toBeGreaterThanOrEqual(2);
        }
        for (const settings of [{ rankOrder: 'exact' as const }, { rankOrder: 'any' as const }]) {
          const plan = typingPlan(card, settings);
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
    const text = JSON.stringify(apps);
    const missing = [...new Set(text)].filter((ch) => ch.codePointAt(0)! >= 0xac00 && !covered(ch.codePointAt(0)!));
    expect(missing.join('')).toBe('');
  });
});

describe('chapter selection', () => {
  it('parses all, one id, and ids joined with +', () => {
    const app = apps.find((a) => a.slug === 'energy')!;
    expect(chapterIds(app, 'all')).toEqual(app.chapters.map((c) => c.id));
    expect(chapterIds(app, 'coal')).toEqual(['coal']);
    expect(chapterIds(app, selectionKey(['coal', 'oil']))).toEqual(['coal', 'oil']);
    expect(chapterIds(app, 'coal+nope')).toBeNull();
    expect(chapterIds(app, 'coal+coal')).toBeNull();
    const n = (id: string) => app.chapters.find((c) => c.id === id)!.cards.length;
    expect(chapterCards(app, 'coal+oil')).toHaveLength(n('coal') + n('oil'));
  });
});
