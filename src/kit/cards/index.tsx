/**
 * Card kinds. To add one: its type in types.ts, a builder in define.ts, and an
 * entry here.
 */
import type { Component } from 'solid-js';
import type { Answer } from '../answers';
import { chartEntries, isRank, parseCloze } from '../define';
import type { CardDef, CardKind, FillMode, StudySettings } from '../types';
import type { BlankSpec } from '../typing';
import { ChartCardView, ClozeCardView, TypeCardView } from './typed';
import { McqCardView } from './McqCard';
import { FlashCardView } from './FlashCard';

export interface CardViewProps<C extends CardDef = CardDef> {
  card: C;
  settings: StudySettings;
  /** Cards without blanks report their outcome here. */
  done: (perfect: boolean) => void;
  /** Call synchronously from the tap that finishes a card, so the keyboard is ready for the next one. */
  prepareNext: () => void;
}

export interface TypingPlan {
  blanks: BlankSpec[];
  mode: FillMode;
}

interface KindDef<C extends CardDef> {
  view: Component<CardViewProps<C>>;
  /** Small label above the prompt. */
  tag: (card: C) => string;
  /** Every answer the card accepts, for the app's vocabulary. */
  answers: (card: C) => Answer[];
  /** Cards answered by typing list their blanks. */
  typing?: (card: C, settings: StudySettings) => TypingPlan;
}

type Kinds = { [K in CardKind]: KindDef<Extract<CardDef, { kind: K }>> };

const clozeBlanks = (text: string) => parseCloze(text).flatMap((p) => ('blank' in p ? [{ id: p.blank, answer: p.answer }] : []));

const kinds: Kinds = {
  chart: {
    view: ChartCardView,
    tag: (card) => (isRank(card) ? '순위' : '빈칸 채우기'),
    answers: (card) => chartEntries(card.chart).map((e) => e.label),
    typing(card, settings) {
      const exact = isRank(card) && settings.rankOrder === 'exact';
      const labels = new Map(chartEntries(card.chart).map((e) => [e.key, e.label]));
      return {
        mode: card.fill === 'rank' ? (exact ? 'sequence' : 'any') : card.fill,
        blanks: card.blanks.map((key, i) => ({
          id: key,
          answer: labels.get(key) ?? key,
          placeholder: exact ? `${i + 1}위` : undefined,
        })),
      };
    },
  },
  type: {
    view: TypeCardView,
    tag: () => '주관식',
    answers: (card) => [card.answer],
    typing: (card) => ({ mode: 'sequence', blanks: [{ id: 'answer', answer: card.answer }] }),
  },
  cloze: {
    view: ClozeCardView,
    tag: () => '빈칸 채우기',
    answers: (card) => clozeBlanks(card.text).map((b) => b.answer),
    typing: (card) => ({ mode: card.fill ?? 'sequence', blanks: clozeBlanks(card.text) }),
  },
  mcq: { view: McqCardView, tag: () => '객관식', answers: (card) => [...card.options] },
  flash: { view: FlashCardView, tag: () => '뒤집기 카드', answers: () => [] },
};

const kind = (card: CardDef) => kinds[card.kind] as unknown as KindDef<CardDef>;

export const typingPlan = (card: CardDef, settings: StudySettings): TypingPlan | null =>
  kind(card).typing?.(card, settings) ?? null;
export const cardView = (card: CardDef) => kind(card).view;
export const cardTag = (card: CardDef) => kind(card).tag(card);
export const cardAnswers = (card: CardDef) => kind(card).answers(card);
