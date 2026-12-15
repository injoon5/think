/**
 * Card kinds. Each kind has a view and, if it uses the keyboard, a `typing`
 * function that lists its blanks. To add a kind: add its type in types.ts, a
 * builder in define.ts, and an entry here.
 */
import type { Component } from 'solid-js';
import type { Answer } from '../answers';
import { parseCloze } from '../define';
import type { CardDef, CardKind, ChartCard, ClozeCard, StudySettings, TypeCard } from '../types';
import type { BlankSpec, FillMode } from '../typing';
import { ChartCardView, ClozeCardView, TypeCardView } from './typed';
import { McqCardView } from './McqCard';
import { FlashCardView } from './FlashCard';

export interface CardViewProps<C extends CardDef = CardDef> {
  card: C;
  settings: StudySettings;
  /** Non-typing cards report their outcome here. */
  done: (perfect: boolean) => void;
  /** Call synchronously from the tap that finishes a card (keeps the keyboard ready for the next one). */
  prepareNext: () => void;
}

export interface TypingPlan {
  blanks: BlankSpec[];
  mode: FillMode;
}

interface KindDef<C extends CardDef> {
  view: Component<CardViewProps<C>>;
  typing?: (card: C, settings: StudySettings) => TypingPlan;
}

type Kinds = { [K in CardKind]: KindDef<Extract<CardDef, { kind: K }>> };

function chartLabel(card: ChartCard, key: string) {
  const c = card.chart;
  if (c.type === 'donut') return c.slices.find((s) => s.key === key)?.label;
  return c.series.find((s) => s.key === key)?.label;
}

export const kinds: Kinds = {
  chart: {
    view: ChartCardView,
    typing(card, settings) {
      const rankExact = card.fill === 'rank' && settings.rankOrder === 'exact';
      const mode: FillMode = card.fill === 'rank' ? (rankExact ? 'sequence' : 'any') : card.fill;
      return {
        mode,
        blanks: card.blanks.map((key, i) => ({
          id: key,
          answer: chartLabel(card, key) ?? key,
          placeholder: rankExact ? `${i + 1}위` : undefined,
        })),
      };
    },
  },
  type: {
    view: TypeCardView,
    typing: (card: TypeCard) => ({ mode: 'sequence', blanks: [{ id: 'answer', answer: card.answer }] }),
  },
  cloze: {
    view: ClozeCardView,
    typing: (card: ClozeCard) => ({
      mode: card.fill ?? 'sequence',
      blanks: parseCloze(card.text).flatMap((p) => ('blank' in p ? [{ id: p.blank, answer: p.answer }] : [])),
    }),
  },
  mcq: { view: McqCardView },
  flash: { view: FlashCardView },
};

export function typingPlan(card: CardDef, settings: StudySettings): TypingPlan | null {
  const k = kinds[card.kind] as KindDef<CardDef>;
  return k.typing ? k.typing(card, settings) : null;
}

export function cardView(card: CardDef): Component<CardViewProps> {
  return kinds[card.kind].view as Component<CardViewProps>;
}

/** Every answer a card accepts, with aliases (used to build the app vocabulary). */
export function cardAnswers(card: CardDef): Answer[] {
  switch (card.kind) {
    case 'chart': {
      const c = card.chart;
      return c.type === 'donut' ? c.slices.map((s) => s.label) : c.series.map((s) => s.label);
    }
    case 'type':
      return [card.answer];
    case 'cloze':
      return parseCloze(card.text).flatMap((p) => ('blank' in p ? [p.answer] : []));
    case 'mcq':
      return [...card.options];
    case 'flash':
      return [];
  }
}
