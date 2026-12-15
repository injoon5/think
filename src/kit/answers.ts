/**
 * Answer matching: normalization, aliases and the vocabulary used for
 * "is this a prefix of a longer known term?" checks while the user types.
 */

/** An answer: the canonical text, or the canonical text plus extra accepted spellings. */
export type Answer = string | { text: string; aliases?: readonly string[] };

/**
 * Spellings accepted everywhere, keyed by the canonical (textbook) term.
 * Spacing is ignored automatically, so only list genuinely different spellings.
 * Avoid aliases that extend a common answer ("러시아" → "러시아연방"): any answer
 * that is a prefix of a longer known term waits ~0.65s before it is accepted.
 * Apps can add more with `defineApp({ aliases })`.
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

/** Lowercase, NFC, and strip whitespace and punctuation so "재생 에너지" == "재생에너지". */
export function normalize(input: string): string {
  return input
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s·・.,!?~\-–—_()[\]'"`’‘“”/]/g, '');
}

export function answerText(a: Answer): string {
  return typeof a === 'string' ? a : a.text;
}

/** All accepted, normalized spellings for an answer (canonical + own aliases + global aliases). */
export function acceptedForms(a: Answer, extra: Record<string, readonly string[]> = {}): string[] {
  const text = answerText(a);
  const own = typeof a === 'string' ? [] : (a.aliases ?? []);
  const forms = [text, ...own, ...(GLOBAL_ALIASES[text] ?? []), ...(extra[text] ?? [])];
  return [...new Set(forms.map(normalize).filter(Boolean))];
}

/**
 * Every term the user could plausibly type in an app. Used to decide whether a
 * correct-so-far attempt might still be growing into a longer term
 * ("인도" → "인도네시아") and whether a finished attempt is a confident miss.
 */
export class Vocab {
  private terms = new Set<string>();

  constructor(answers: Iterable<Answer> = [], extra: Record<string, readonly string[]> = {}) {
    for (const [k, v] of Object.entries(GLOBAL_ALIASES)) this.addForms([k, ...v]);
    for (const [k, v] of Object.entries(extra)) this.addForms([k, ...v]);
    for (const a of answers) this.addForms(acceptedForms(a, extra));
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

  /** True when some known term is strictly longer and starts with `norm`. */
  hasLongerTerm(norm: string): boolean {
    if (!norm) return false;
    for (const t of this.terms) if (t.length > norm.length && t.startsWith(norm)) return true;
    return false;
  }
}

/* ------------------------------------------------------------------------ */
/* Hangul helpers                                                            */
/* ------------------------------------------------------------------------ */

const S_BASE = 0xac00;
const S_END = 0xd7a3;
// Final consonants (jongseong) as compatibility jamo, index 0 = none.
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
// Compound finals → [first, second].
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
 * Korean particle that fits `word`: `josa('일본', '이', '가')` → '이'.
 * Picks by whether the last syllable has a final consonant; a word that doesn't
 * end in Hangul gets both forms, e.g. '이(가)'.
 */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  const code = word.trim().codePointAt(word.trim().length - 1) ?? 0;
  if (code < 0xac00 || code > 0xd7a3) return `${withFinal}(${withoutFinal})`;
  const final = (code - 0xac00) % 28;
  // 으로/로: a final ㄹ (8) takes 로.
  if (withFinal === '으로' && final === 8) return withoutFinal;
  return final ? withFinal : withoutFinal;
}
