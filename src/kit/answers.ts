export type Answer = string | { text: string; aliases?: readonly string[] };

/**
 * Spellings accepted in every app, keyed by the textbook term. Spacing and
 * punctuation never matter, so list only different spellings.
 */
export const GLOBAL_ALIASES: Record<string, readonly string[]> = {
  오스트레일리아: ['호주'],
  사우디아라비아: ['사우디'],
  '남아프리카 공화국': ['남아공', '남아프리카'],
  튀르키예: ['터키'],
  대한민국: ['한국', '남한'],
  에스파냐: ['스페인'],
  미국: ['미합중국'],
  '재생 에너지': ['재생', '신재생', '신재생 에너지', '재생에너지'],
  '수력 및 신재생 에너지': ['수력 신재생', '수력 및 신재생', '수력과 신재생 에너지', '수력 및 신재생에너지'],
  천연가스: ['천연 가스'],
};

export function normalize(input: string): string {
  return input
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s·・.,!?~\-–—_()[\]'"`’‘“”/]/g, '');
}

export function answerText(a: Answer): string {
  return typeof a === 'string' ? a : a.text;
}

/** Every accepted spelling of an answer, normalized. */
export function acceptedForms(a: Answer, extra: Readonly<Record<string, readonly string[]>> = {}): string[] {
  const text = answerText(a);
  const own = typeof a === 'string' ? [] : (a.aliases ?? []);
  const forms = [text, ...own, ...(GLOBAL_ALIASES[text] ?? []), ...(extra[text] ?? [])];
  return [...new Set(forms.map(normalize).filter(Boolean))];
}

/**
 * Every term a learner might type in an app: tells whether a correct attempt
 * may still grow into a longer term (인도 → 인도네시아), and whether a wrong one
 * is a whole word rather than a word in progress.
 */
export class Vocab {
  private terms = new Set<string>();
  private readonly aliases: Readonly<Record<string, readonly string[]>>;

  /** `aliases`: the app's own, on top of GLOBAL_ALIASES. */
  constructor(answers: Iterable<Answer> = [], aliases: Readonly<Record<string, readonly string[]>> = {}) {
    this.aliases = aliases;
    for (const [k, v] of Object.entries(GLOBAL_ALIASES)) this.addForms([k, ...v]);
    for (const [k, v] of Object.entries(aliases)) this.addForms([k, ...v]);
    for (const a of answers) this.addForms(this.accepted(a));
  }

  /** Every accepted spelling of an answer, normalized. */
  accepted(a: Answer): string[] {
    return acceptedForms(a, this.aliases);
  }

  private addForms(forms: readonly string[]) {
    for (const f of forms) {
      const n = normalize(f);
      if (n) this.terms.add(n);
    }
  }

  has(norm: string): boolean {
    return this.terms.has(norm);
  }

  hasLongerTerm(norm: string): boolean {
    if (!norm) return false;
    for (const t of this.terms) if (t.length > norm.length && t.startsWith(norm)) return true;
    return false;
  }
}

const S_BASE = 0xac00;
const S_END = 0xd7a3;
/** Final consonants as compatibility jamo; index 0 is none. */
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const COMPOUND: Record<string, [string, string]> = {
  ㄳ: ['ㄱ', 'ㅅ'], ㄵ: ['ㄴ', 'ㅈ'], ㄶ: ['ㄴ', 'ㅎ'], ㄺ: ['ㄹ', 'ㄱ'], ㄻ: ['ㄹ', 'ㅁ'],
  ㄼ: ['ㄹ', 'ㅂ'], ㄽ: ['ㄹ', 'ㅅ'], ㄾ: ['ㄹ', 'ㅌ'], ㄿ: ['ㄹ', 'ㅍ'], ㅀ: ['ㄹ', 'ㅎ'], ㅄ: ['ㅂ', 'ㅅ'],
};

function split(ch: string): { base: number; jong: number } | null {
  const c = ch.codePointAt(0) ?? 0;
  if (c < S_BASE || c > S_END) return null;
  const off = c - S_BASE;
  return { base: off - (off % 28), jong: off % 28 };
}

/**
 * A Korean IME keeps the last syllable "open". After "러시아" is accepted, typing
 * ㅇ for the next answer turns the field into "러시앙". This returns the jamo that
 * leaked into the already-accepted syllable ("ㅇ"), or null if `actual` is not
 * `expected` plus a trailing consonant.
 */
export function leakedJamo(expected: string, actual: string): string | null {
  if (!expected || expected.length !== actual.length) return null;
  if (expected.slice(0, -1) !== actual.slice(0, -1)) return null;
  const e = split(expected.slice(-1));
  const a = split(actual.slice(-1));
  if (!e || !a || e.base !== a.base || a.jong === e.jong) return null;
  if (e.jong === 0) return JONG[a.jong];
  const pair = COMPOUND[JONG[a.jong]];
  if (pair && pair[0] === JONG[e.jong]) return pair[1];
  return null;
}

/**
 * The particle that fits `word`: `josa('일본', '이', '가')` is '이'. A word
 * that doesn't end in Hangul gets both forms, '이(가)'.
 */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  const s = split(word.trim().slice(-1));
  if (!s) return `${withFinal}(${withoutFinal})`;
  // 으로/로: a final ㄹ takes 로.
  if (withFinal === '으로' && JONG[s.jong] === 'ㄹ') return withoutFinal;
  return s.jong ? withFinal : withoutFinal;
}
