/**
 * The typing engine behind every fill-in-the-blank card.
 *
 * One <input> feeds the whole session (so the phone keyboard never closes).
 * The engine never edits that input. It keeps a "consumed" offset into the
 * raw value, so text typed after an accepted answer becomes the next attempt,
 * even while the Korean IME is still composing the last syllable.
 *
 * Plain TypeScript with no Solid dependency, so it can be unit-tested. The Player
 * mirrors `snapshot()` into a signal after every call.
 */
import { type Answer, Vocab, acceptedForms, answerText, leakedJamo, normalize } from './answers';

export type FillMode = 'sequence' | 'any';

export interface BlankSpec {
  /** Stable id; charts look slots up by this. */
  id: string;
  answer: Answer;
  /** Shown in the empty slot, e.g. "1위". */
  placeholder?: string;
}

export interface SlotState {
  id: string;
  answer: string;
  placeholder?: string;
  filled: boolean;
  revealed: boolean;
  misses: number;
}

export interface WrongInfo {
  id: string | null;
  /** miss: just wrong. order: right answer, wrong slot. dup: already filled. */
  reason: 'miss' | 'order' | 'dup';
  text: string;
  n: number;
}

export interface TypingSnapshot {
  slots: Record<string, SlotState>;
  order: string[];
  active: string | null;
  attempt: string;
  pending: string | null;
  done: boolean;
  misses: number;
  reveals: number;
  wrong: WrongInfo | null;
  lastFilled: string | null;
}

export type TypingEvent =
  | { type: 'idle' }
  | { type: 'pending'; id: string; delay: number }
  | { type: 'suspect'; delay: number }
  | { type: 'correct'; id: string; done: boolean }
  | { type: 'wrong'; info: WrongInfo };

/** How long a correct attempt waits when it could still grow into a longer known term. */
export const PENDING_DELAY = 650;
/** How long a finished-looking wrong term sits before it counts as a miss. */
export const SUSPECT_DELAY = 900;

export class TypingEngine {
  readonly mode: FillMode;
  private readonly accept = new Map<string, string[]>();
  private readonly vocab: Vocab;
  private slots: Record<string, SlotState> = {};
  private order: string[];
  private active: string | null;
  private raw = '';
  private consumed = 0;
  private consumedText = '';
  private attempt = '';
  private pending: string | null = null;
  private misses = 0;
  private reveals = 0;
  private wrong: WrongInfo | null = null;
  private wrongCount = 0;
  private lastFilled: string | null = null;

  constructor(blanks: readonly BlankSpec[], mode: FillMode, vocab: Vocab, aliases: Record<string, readonly string[]> = {}) {
    this.mode = mode;
    this.vocab = vocab;
    this.order = blanks.map((b) => b.id);
    for (const b of blanks) {
      this.accept.set(b.id, acceptedForms(b.answer, aliases));
      this.slots[b.id] = {
        id: b.id,
        answer: answerText(b.answer),
        placeholder: b.placeholder,
        filled: false,
        revealed: false,
        misses: 0,
      };
    }
    this.active = this.order[0] ?? null;
  }

  get done(): boolean {
    return this.order.every((id) => this.slots[id].filled);
  }

  snapshot(): TypingSnapshot {
    return {
      slots: structuredClone(this.slots),
      order: [...this.order],
      active: this.active,
      attempt: this.attempt,
      pending: this.pending,
      done: this.done,
      misses: this.misses,
      reveals: this.reveals,
      wrong: this.wrong && { ...this.wrong },
      lastFilled: this.lastFilled,
    };
  }

  /** Input state to pass to the next card's engine (text typed early carries over). */
  handoff(): { raw: string; consumed: number; consumedText: string } {
    return { raw: this.raw, consumed: this.consumed, consumedText: this.consumedText };
  }

  /**
   * Input state for an engine that starts with no handoff: whatever the input still
   * holds is left over from an earlier card (e.g. a syllable that was mid-composition
   * when the input could not be cleared), so all of it counts as consumed.
   */
  static leftover(value: string): { raw: string; consumed: number; consumedText: string } {
    return { raw: value, consumed: value.length, consumedText: value };
  }

  /** Continue from a previous engine's input state, then evaluate what is already typed. */
  resume(h: { raw: string; consumed: number; consumedText: string }): TypingEvent {
    this.raw = h.raw;
    this.consumed = h.consumed;
    this.consumedText = h.consumedText;
    return this.input(h.raw);
  }

  /** Feed the full current value of the input. */
  input(raw: string): TypingEvent {
    this.raw = raw;
    if (raw.length < this.consumed) {
      // Backspaced into already-accepted text: just move the boundary.
      this.consumed = raw.length;
      this.consumedText = raw;
    }
    const head = raw.slice(0, this.consumed);
    const tail = raw.slice(this.consumed);
    if (head === this.consumedText) {
      this.attempt = tail;
    } else {
      const leak = leakedJamo(this.consumedText, head);
      this.attempt = (leak ?? '') + tail;
      if (!leak) {
        this.consumedText = head;
      }
    }
    this.pending = null;
    // A finished card keeps tracking the raw value (for handoff) but evaluates nothing.
    if (this.done) return { type: 'idle' };
    return this.evaluate(false);
  }

  /** Enter / 확인. */
  submit(): TypingEvent {
    if (this.done) return { type: 'idle' };
    return this.evaluate(true);
  }

  /** Called by the Player when a pending match's delay has passed with no new input. */
  commitPending(): TypingEvent {
    if (!this.pending) return { type: 'idle' };
    const id = this.pending;
    if (!this.accept.get(id)!.includes(normalize(this.attempt))) return { type: 'idle' };
    return this.fill(id);
  }

  /** Called by the Player when a suspect attempt has sat idle. */
  commitSuspect(): TypingEvent {
    const ev = this.evaluate(false);
    if (ev.type !== 'suspect') return ev;
    return this.miss(normalize(this.attempt));
  }

  /** Show the answer for the active (or next) slot. The user still types it to move on. */
  reveal(): string | null {
    if (this.done) return null;
    const target =
      this.active && !this.slots[this.active].filled ? this.active : this.order.find((id) => !this.slots[id].filled)!;
    if (!this.slots[target].revealed) {
      this.slots[target].revealed = true;
      this.reveals++;
    }
    this.active = target;
    return target;
  }

  /** Tap on a slot. Only meaningful in sequence mode. */
  activate(id: string): TypingEvent {
    if (!this.slots[id] || this.slots[id].filled) return { type: 'idle' };
    this.active = id;
    this.pending = null;
    return this.evaluate(false);
  }

  /**
   * The Player calls this when the IME is idle; it returns what the input's value
   * should become (only the current attempt). After this, raw === attempt.
   */
  rebase(): string {
    this.raw = this.attempt;
    this.consumed = 0;
    this.consumedText = '';
    return this.raw;
  }

  /** True when the input holds text that rebase() would drop. */
  get needsRebase(): boolean {
    return this.consumed > 0 || this.raw !== this.attempt;
  }

  private candidates(): string[] {
    if (this.mode === 'sequence') return this.active && !this.slots[this.active].filled ? [this.active] : [];
    return this.order.filter((id) => !this.slots[id].filled);
  }

  private evaluate(final: boolean): TypingEvent {
    const norm = normalize(this.attempt);
    if (!norm) return { type: 'idle' };
    const cands = this.candidates();
    const hit = cands.find((id) => this.accept.get(id)!.includes(norm));
    if (hit) {
      if (!final && this.vocab.hasLongerTerm(norm)) {
        this.pending = hit;
        return { type: 'pending', id: hit, delay: PENDING_DELAY };
      }
      return this.fill(hit);
    }
    if (final) return this.miss(norm);
    const growing = cands.some((id) => this.accept.get(id)!.some((a) => a.startsWith(norm)));
    if (!growing && (this.vocab.has(norm) || this.isFilledAnswer(norm))) {
      return { type: 'suspect', delay: this.vocab.hasLongerTerm(norm) ? SUSPECT_DELAY * 1.6 : SUSPECT_DELAY };
    }
    return { type: 'idle' };
  }

  private isFilledAnswer(norm: string): boolean {
    return this.order.some((id) => this.slots[id].filled && this.accept.get(id)!.includes(norm));
  }

  private consumeAttempt() {
    this.consumed = this.raw.length;
    this.consumedText = this.raw;
    this.attempt = '';
    this.pending = null;
  }

  private fill(id: string): TypingEvent {
    this.slots[id].filled = true;
    this.lastFilled = id;
    this.consumeAttempt();
    if (this.mode === 'sequence') {
      const i = this.order.indexOf(id);
      const rest = [...this.order.slice(i + 1), ...this.order.slice(0, i)];
      this.active = rest.find((o) => !this.slots[o].filled) ?? null;
    } else {
      this.active = this.order.find((o) => !this.slots[o].filled && this.slots[o].revealed) ??
        this.order.find((o) => !this.slots[o].filled) ??
        null;
    }
    return { type: 'correct', id, done: this.done };
  }

  private miss(norm: string): TypingEvent {
    const text = this.attempt;
    let reason: WrongInfo['reason'] = 'miss';
    if (this.isFilledAnswer(norm)) reason = 'dup';
    else if (
      this.mode === 'sequence' &&
      this.order.some((o) => o !== this.active && !this.slots[o].filled && this.accept.get(o)!.includes(norm))
    )
      reason = 'order';
    const id = this.active;
    if (reason !== 'dup') {
      this.misses++;
      if (id) this.slots[id].misses++;
    }
    this.consumeAttempt();
    this.wrong = { id, reason, text, n: ++this.wrongCount };
    return { type: 'wrong', info: this.wrong };
  }
}
