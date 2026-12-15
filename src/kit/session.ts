/**
 * Session queue: shuffle, re-ask missed cards at the end, score first tries.
 * Plain TypeScript; the Player mirrors it into signals.
 */

export interface SessionResult {
  /** Cards answered with no miss and no reveal on the first try. */
  perfect: number;
  total: number;
  /** Indices into the original card list that were missed on the first try. */
  missed: number[];
  ms: number;
}

/** Small seeded PRNG so tests and "retry" are deterministic when needed. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rand: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class Session {
  readonly count: number;
  private queue: number[];
  private pos = 0;
  private first = new Map<number, boolean>();
  private retries = new Map<number, number>();
  private readonly maxRetries: number;
  private readonly started = Date.now();
  private finishedAt = 0;

  constructor(count: number, opts: { order?: number[]; shuffle?: boolean; rand?: () => number; maxRetries?: number } = {}) {
    this.count = count;
    const base = opts.order ?? Array.from({ length: count }, (_, i) => i);
    this.queue = opts.shuffle ? shuffle(base, opts.rand) : [...base];
    this.maxRetries = opts.maxRetries ?? 2;
  }

  /** Index (into the card list) of the card on screen, or null when finished. */
  get current(): number | null {
    return this.pos < this.queue.length ? this.queue[this.pos] : null;
  }

  /** The card after the current one, so the Player can prepare (e.g. focus the input). */
  get next(): number | null {
    return this.pos + 1 < this.queue.length ? this.queue[this.pos + 1] : null;
  }

  get position(): number {
    return this.pos;
  }

  get length(): number {
    return this.queue.length;
  }

  get done(): boolean {
    return this.pos >= this.queue.length;
  }

  /** Is the current card a retry of one missed earlier? */
  get isRetry(): boolean {
    const c = this.current;
    return c !== null && this.first.has(c);
  }

  /** Report the current card's outcome and advance. Missed cards are queued again. */
  complete(perfect: boolean, appendRetry = true): void {
    const idx = this.current;
    if (idx === null) return;
    if (!this.first.has(idx)) this.first.set(idx, perfect);
    // A retry that is also missed gets re-queued once more, up to maxRetries.
    if (!perfect && appendRetry && (this.retries.get(idx) ?? 0) < this.maxRetries) {
      this.retries.set(idx, (this.retries.get(idx) ?? 0) + 1);
      this.queue.push(idx);
    }
    this.pos++;
    if (this.done && !this.finishedAt) this.finishedAt = Date.now();
  }

  result(): SessionResult {
    const missed = [...this.first.entries()].filter(([, ok]) => !ok).map(([i]) => i);
    return {
      perfect: [...this.first.values()].filter(Boolean).length,
      total: this.first.size,
      missed,
      ms: (this.finishedAt || Date.now()) - this.started,
    };
  }
}
