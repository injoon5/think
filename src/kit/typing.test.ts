import { describe, expect, it } from 'vitest';
import { Vocab, josa, leakedJamo, normalize, acceptedForms } from './answers';
import { Session, mulberry32 } from './session';
import { TypingEngine, type TypingEvent } from './typing';

const vocab = new Vocab(['중국', '인도', '인도네시아', '미국', '러시아', '일본', '오스트레일리아', '재생 에너지', '석유', '석탄']);

/** Type a sequence of raw input values, as an IME would emit them. */
function typeAll(e: TypingEngine, values: string[]): TypingEvent[] {
  return values.map((v) => e.input(v));
}

describe('answers', () => {
  it('normalizes spacing and punctuation', () => {
    expect(normalize(' 재생 에너지 ')).toBe('재생에너지');
    expect(normalize('태양광·태양열')).toBe('태양광태양열');
  });
  it('accepts global aliases', () => {
    expect(acceptedForms('오스트레일리아')).toContain('호주');
    expect(acceptedForms('남아프리카 공화국')).toContain('남아공');
  });
  it('detects a consonant leaked into an accepted syllable', () => {
    expect(leakedJamo('러시아', '러시앙')).toBe('ㅇ');
    expect(leakedJamo('중국', '중굯')).toBe('ㅅ');
    expect(leakedJamo('중국', '중국')).toBeNull();
    expect(leakedJamo('미국', '미구')).toBeNull();
  });
});

describe('TypingEngine (sequence)', () => {
  const blanks = [
    { id: 'a', answer: '중국', placeholder: '1위' },
    { id: 'b', answer: '인도', placeholder: '2위' },
    { id: 'c', answer: '인도네시아', placeholder: '3위' },
  ];

  it('accepts a correct answer as soon as it is typed and moves on', () => {
    const e = new TypingEngine(blanks, 'sequence', vocab);
    const evs = typeAll(e, ['ㅈ', '주', '중', '중ㄱ', '중구', '중국']);
    expect(evs.at(-1)).toEqual({ type: 'correct', id: 'a', done: false });
    expect(e.snapshot().active).toBe('b');
    expect(e.snapshot().attempt).toBe('');
  });

  it('keeps reading after an accepted answer without clearing the input', () => {
    const e = new TypingEngine(blanks, 'sequence', vocab);
    e.input('중국');
    e.input('중국ㅇ');
    expect(e.snapshot().attempt).toBe('ㅇ');
  });

  it('waits when the answer is a prefix of a longer known term (인도 → 인도네시아)', () => {
    const e = new TypingEngine(blanks, 'sequence', vocab);
    e.input('중국');
    expect(e.input('중국인도')).toMatchObject({ type: 'pending', id: 'b' });
    expect(e.commitPending()).toMatchObject({ type: 'correct', id: 'b' });
    expect(e.snapshot().active).toBe('c');
    expect(e.input('중국인도인도네시아')).toMatchObject({ type: 'correct', id: 'c', done: true });
  });

  it('flags a wrong order without filling', () => {
    const e = new TypingEngine(blanks, 'sequence', vocab);
    const ev = e.input('인도네시아');
    expect(ev.type).toBe('suspect');
    const miss = e.commitSuspect();
    expect(miss).toMatchObject({ type: 'wrong', info: { reason: 'order', id: 'a' } });
    expect(e.snapshot().misses).toBe(1);
  });

  it('counts Enter on a non-answer as a miss', () => {
    const e = new TypingEngine(blanks, 'sequence', vocab);
    e.input('중');
    expect(e.submit()).toMatchObject({ type: 'wrong', info: { reason: 'miss' } });
  });

  it('accepts aliases', () => {
    const e = new TypingEngine([{ id: 'x', answer: '오스트레일리아' }], 'sequence', vocab);
    expect(e.input('호주')).toMatchObject({ type: 'correct', done: true });
  });

  it('reveal marks the card missed but the answer must still be typed', () => {
    const e = new TypingEngine(blanks, 'sequence', vocab);
    expect(e.reveal()).toBe('a');
    expect(e.snapshot().slots.a.filled).toBe(false);
    e.input('중국');
    expect(e.snapshot().slots.a.filled).toBe(true);
    expect(e.snapshot().reveals).toBe(1);
  });

  it('recovers when the IME folds the next consonant into the accepted syllable', () => {
    const e = new TypingEngine(
      [
        { id: 'a', answer: '러시아' },
        { id: 'b', answer: '인도' },
      ],
      'sequence',
      vocab,
    );
    e.input('러시아');
    e.input('러시앙');
    expect(e.snapshot().attempt).toBe('ㅇ');
    e.input('러시아이');
    expect(e.snapshot().attempt).toBe('이');
    e.input('러시아인도');
    expect(e.commitPending()).toMatchObject({ type: 'correct', id: 'b', done: true });
  });

  it('hands typed text over to the next card', () => {
    const e = new TypingEngine([{ id: 'a', answer: '미국' }], 'sequence', vocab);
    e.input('미국');
    e.input('미국ㅈ');
    const next = new TypingEngine([{ id: 'b', answer: '중국' }], 'sequence', vocab);
    next.resume(e.handoff());
    expect(next.snapshot().attempt).toBe('ㅈ');
    expect(next.input('미국중국')).toMatchObject({ type: 'correct', id: 'b' });
  });

  it('ignores text left in the input by an earlier card when there is no handoff', () => {
    // A typing card ended mid-composition, then a multiple-choice card came between.
    const next = new TypingEngine([{ id: 'b', answer: '중국' }], 'sequence', vocab);
    expect(next.resume(TypingEngine.leftover('미국석탄'))).toEqual({ type: 'idle' });
    expect(next.snapshot().attempt).toBe('');
    next.input('미국석탄ㅈ');
    expect(next.snapshot().attempt).toBe('ㅈ');
    expect(next.input('미국석탄중국')).toMatchObject({ type: 'correct', id: 'b', done: true });
  });
});

describe('TypingEngine (any order)', () => {
  const blanks = [
    { id: '중국', answer: '중국' },
    { id: '인도', answer: '인도' },
    { id: '일본', answer: '일본' },
  ];
  it('fills whichever blank matches', () => {
    const e = new TypingEngine(blanks, 'any', vocab);
    expect(e.input('일본')).toMatchObject({ type: 'correct', id: '일본' });
    expect(e.input('일본중국')).toMatchObject({ type: 'correct', id: '중국' });
  });
  it('treats a repeated answer as a duplicate, not a miss', () => {
    const e = new TypingEngine(blanks, 'any', vocab);
    e.input('일본');
    e.input('일본일본');
    expect(e.commitSuspect()).toMatchObject({ type: 'wrong', info: { reason: 'dup' } });
    expect(e.snapshot().misses).toBe(0);
  });
});

describe('Session', () => {
  it('re-queues missed cards and scores first tries', () => {
    const s = new Session(3, { shuffle: true, rand: mulberry32(1) });
    const seen: number[] = [];
    let first = true;
    while (!s.done) {
      seen.push(s.current!);
      s.complete(!(first && s.current === seen[0]));
      first = false;
    }
    expect(seen.length).toBe(4);
    expect(seen.at(-1)).toBe(seen[0]);
    expect(s.result()).toMatchObject({ perfect: 2, total: 3, missed: [seen[0]] });
  });
});

describe('josa', () => {
  it('picks the particle from the last syllable', () => {
    expect(josa('일본', '이', '가')).toBe('이');
    expect(josa('인도', '이', '가')).toBe('가');
    expect(josa('석탄', '을', '를')).toBe('을');
    expect(josa('석유', '을', '를')).toBe('를');
    expect(josa('서울', '으로', '로')).toBe('로');
    expect(josa('LNG', '이', '가')).toBe('이(가)');
  });
});
