/**
 * Runs a study session: one card at a time, typing engine for blank cards,
 * retries for missed cards, and a summary at the end.
 *
 * Input flow: the app-wide <input> (keyboard.tsx) → TypingEngine → Slots.
 * The input is never unmounted or re-created, so the phone keyboard stays open
 * from the first card to the last. Typing a correct answer fills the blank and
 * moves on by itself; Enter / 확인 is only needed to give up on a wrong attempt.
 */
import { useNavigate } from '@solidjs/router';
import { Show, createMemo, createSignal, flush, onSettled, useContext } from 'solid-js';
import { Dynamic } from '@solidjs/web';
import { Vocab, josa } from '../answers';
import { cardAnswers, cardView, typingPlan } from '../cards';
import { ALL, type Run, buildRun, chapterCards, runScores, syncKeyboard, takeRun } from '../run';
import { StudyContext } from '../store';
import { TypingEngine, type TypingEvent } from '../typing';
import type { AppDef, CardDef } from '../types';
import { IconClose } from './icons';
import { Roll } from './Roll';
import { answerInput, blurAnswerInput, focusAnswerInput, lockPage } from './keyboard';
import { TypingContext, keepFocus } from './Slot';
import { Summary } from './Summary';

interface Note {
  text: string;
  tone: 'wrong' | 'info';
  n: number;
}

export function Player(props: { app: AppDef; chapter: string }) {
  const study = useContext(StudyContext)!;
  const navigate = useNavigate();
  const exit = () => navigate(`/${props.app.slug}`);

  const [run, setRun] = createSignal<Run>(() => takeRun(props.app.slug, props.chapter) ?? buildRun(props.app, props.chapter));
  // Bumped when the session advances (new card) and on every typing change.
  const [tick, setTick] = createSignal(0);
  const [ttick, setTtick] = createSignal(0);
  const [note, setNote] = createSignal<Note | null>(null);
  const [wrongFlash, setWrongFlash] = createSignal<string | null>(null);
  const [finishing, setFinishing] = createSignal(false);

  const vocab = createMemo(
    () => new Vocab(props.app.chapters.flatMap((c) => c.cards.flatMap(cardAnswers)), props.app.aliases ?? {}),
  );

  const entry = createMemo(() => {
    tick();
    const r = run();
    const i = r.session.current;
    return i === null ? null : { card: r.cards[i], key: `${r.id}:${r.session.position}`, retry: r.session.isRetry };
  });

  const engine = createMemo(() => {
    const e = entry();
    if (!e) return null;
    const plan = typingPlan(e.card, study.state.settings);
    return plan ? new TypingEngine(plan.blanks, plan.mode, vocab(), props.app.aliases ?? {}) : null;
  });

  const tsnap = createMemo(() => {
    ttick();
    return engine()?.snapshot() ?? null;
  });

  const progress = createMemo(() => {
    tick();
    const s = run().session;
    return { pos: s.position, len: s.length, done: s.done };
  });

  /* ---------------------------------------------------------------------- */
  /* Typing plumbing (plain variables: event handlers own them)             */
  /* ---------------------------------------------------------------------- */

  let composing = false;
  let submitAfterComposition = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let flashTimer: ReturnType<typeof setTimeout> | undefined;
  let bound: TypingEngine | null = null;
  /** Input state handed from a finished typing card to the next one; null when there is none. */
  let carry: { raw: string; consumed: number; consumedText: string } | null = null;
  let locked = false;
  let noteN = 0;

  const input = () => answerInput();
  const bump = () => setTtick((n) => n + 1);
  const clearTimer = () => {
    clearTimeout(timer);
    timer = undefined;
  };

  /** The engine for the card on screen, picking up whatever was typed during the transition. */
  function bind(): TypingEngine | null {
    const e = engine();
    if (e && e !== bound) {
      bound = e;
      locked = false;
      // No handoff: text still in the input belongs to an earlier card, never to this one.
      const ev = e.resume(carry ?? TypingEngine.leftover(input()?.value ?? ''));
      carry = null;
      rebaseIfIdle(e);
      handle(e, ev);
    }
    return e;
  }

  function rebaseIfIdle(e: TypingEngine) {
    const el = input();
    if (el && !composing && e.needsRebase) el.value = e.rebase();
  }

  function handle(e: TypingEngine, ev: TypingEvent) {
    bump();
    switch (ev.type) {
      case 'pending':
        timer = setTimeout(() => e === bound && handle(e, e.commitPending()), ev.delay);
        break;
      case 'suspect':
        timer = setTimeout(() => e === bound && handle(e, e.commitSuspect()), ev.delay);
        break;
      case 'correct':
        setNote(null);
        rebaseIfIdle(e);
        if (ev.done) finishCard(e);
        break;
      case 'wrong': {
        const { info } = ev;
        const text =
          info.reason === 'order'
            ? '순서가 달라요'
            : info.reason === 'dup'
              ? '이미 입력했어요'
              : `'${info.text.trim()}'${josa(info.text, '이', '가')} 아니에요`;
        setNote({ text, tone: 'wrong', n: ++noteN });
        flashWrong(info.id);
        rebaseIfIdle(e);
        break;
      }
    }
  }

  function flashWrong(id: string | null) {
    clearTimeout(flashTimer);
    setWrongFlash(null);
    requestAnimationFrame(() => {
      setWrongFlash(id ?? '__dock');
      flashTimer = setTimeout(() => setWrongFlash(null), 380);
    });
  }

  function feed() {
    const el = input();
    if (!el) return;
    const e = bind();
    if (!e) {
      if (!composing) el.value = '';
      return;
    }
    clearTimer();
    if (note()?.tone === 'wrong') setNote(null);
    handle(e, e.input(el.value));
  }

  function submit() {
    const e = bind();
    if (!e || locked) return;
    clearTimer();
    handle(e, e.submit());
  }

  function reveal() {
    const e = bind();
    if (!e || locked) return;
    const id = e.reveal();
    if (id) {
      const s = e.snapshot().slots[id];
      setNote({ text: `정답은 '${s.answer}'. 그대로 입력하세요`, tone: 'info', n: ++noteN });
    }
    bump();
    focusAnswerInput();
  }

  function finishCard(e: TypingEngine) {
    locked = true;
    const snap = e.snapshot();
    const perfect = snap.misses === 0 && snap.reveals === 0;
    setTimeout(() => {
      if (e !== bound) return;
      carry = e.handoff();
      advance(perfect, false);
    }, 520);
  }

  /** Move to the next card. `fromTap`: called inside a user gesture (can open the keyboard). */
  function advance(perfect: boolean, fromTap: boolean) {
    const r = run();
    if (fromTap) syncKeyboard(r, study.state.settings, 'next');
    r.session.complete(perfect);
    setNote(null);
    clearTimer();
    if (r.session.done) {
      for (const [chapter, accuracy] of runScores(props.app, r)) study.record(props.app.slug, chapter, accuracy);
      setFinishing(true);
      blurAnswerInput();
      const el = input();
      if (el) el.value = '';
      carry = null;
    }
    setTick((n) => n + 1);
    flush();
    // Typing cards resume from the carried input; others drop it.
    if (!bind()) {
      carry = null;
      const el = input();
      if (el && !composing) el.value = '';
      if (!fromTap) blurAnswerInput();
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Listeners                                                               */
  /* ---------------------------------------------------------------------- */

  onSettled(() => lockPage());

  onSettled(() => {
    const el = input();
    if (!el) return;
    el.value = '';
    const onInput = () => feed();
    const onStart = () => (composing = true);
    const onEnd = () => {
      composing = false;
      setTimeout(() => {
        if (composing) return;
        const e = bind();
        if (e) rebaseIfIdle(e);
        // No typing card on screen: drop the syllable that was composing when it was accepted.
        else el.value = '';
        if (submitAfterComposition) {
          submitAfterComposition = false;
          submit();
        }
      }, 0);
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Enter') return;
      ev.preventDefault();
      if (ev.isComposing || ev.keyCode === 229) submitAfterComposition = true;
      else submit();
    };
    // Desktop: typing anywhere goes to the answer; Esc leaves.
    const onWindowKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') return exit();
      if (!engine() || document.activeElement === el || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (ev.key.length === 1) el.focus({ preventScroll: true });
    };

    el.addEventListener('input', onInput);
    el.addEventListener('compositionstart', onStart);
    el.addEventListener('compositionend', onEnd);
    el.addEventListener('keydown', onKeyDown);
    window.addEventListener('keydown', onWindowKey);

    // Desktop (or a reload): focus right away. Phones only show the keyboard after a tap.
    if (engine()) {
      if (document.activeElement !== el) el.focus({ preventScroll: true });
      bind();
    }

    return () => {
      clearTimer();
      clearTimeout(flashTimer);
      el.removeEventListener('input', onInput);
      el.removeEventListener('compositionstart', onStart);
      el.removeEventListener('compositionend', onEnd);
      el.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keydown', onWindowKey);
      el.value = '';
      el.blur();
    };
  });

  const typingView = {
    snap: tsnap,
    wrongFlash,
    activate(id: string) {
      const e = bind();
      if (!e || locked) return;
      clearTimer();
      handle(e, e.activate(id));
      focusAnswerInput();
    },
    note,
    reveal,
    canReveal: () => {
      const s = tsnap();
      return !!s && !s.done && !activeSlot()?.revealed;
    },
  };

  const restart = (cards: CardDef[] | null) => {
    const r = buildRun(props.app, props.chapter, cards ?? chapterCards(props.app, props.chapter));
    syncKeyboard(r, study.state.settings);
    bound = null;
    setFinishing(false);
    setRun(r);
    setTick((n) => n + 1);
  };

  const activeSlot = () => {
    const s = tsnap();
    return s?.active ? s.slots[s.active] : null;
  };

  return (
    <div
      data-accent={props.app.accent}
      class="fixed inset-x-0 flex flex-col bg-bg"
      // The status bar's inset has ~12px of empty space under the clock; the top bar sits in it.
      style={{ top: 'var(--vv-top)', height: 'var(--vvh)', 'padding-top': 'max(0px, calc(var(--safe-t) - 12px))' }}
    >
      <div class="mx-auto flex min-h-0 w-full max-w-[600px] flex-1 flex-col">
        {/* Top bar */}
        <div class="flex h-10 shrink-0 items-center gap-3 px-3">
          <button
            type="button"
            class="press grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2"
            aria-label="그만하기"
            onPointerDown={keepFocus}
            onClick={exit}
          >
            <IconClose size={22} weight="semibold" />
          </button>
          <div class="progress flex-1" role="progressbar" aria-valuemin="0" aria-valuemax={progress().len} aria-valuenow={progress().pos}>
            <div style={{ '--p': String(progress().len ? Math.max(0.06, progress().pos / progress().len) : 0) }} />
          </div>
          <span class="min-w-12 text-end text-body font-bold text-muted tnum">
            <Roll value={Math.min(progress().pos + 1, progress().len)} trend={1} /> / {progress().len}
          </span>
        </div>

        <Show
          when={!finishing()}
          fallback={
            <Summary
              app={props.app}
              chapter={props.chapter}
              run={run()}
              onRetryMissed={(cards) => restart(cards)}
              onRestart={() => restart(null)}
              onExit={exit}
            />
          }
        >
          <TypingContext value={typingView}>
            <Show when={entry()} keyed>
              {(e) => (
                <div class="card-in safe-bottom flex min-h-0 flex-1 flex-col">
                  <CardTag card={e.card} retry={e.retry} />
                  <Dynamic
                    component={cardView(e.card)}
                    card={e.card}
                    settings={study.state.settings}
                    done={(perfect: boolean) => advance(perfect, true)}
                    prepareNext={() => syncKeyboard(run(), study.state.settings, 'next')}
                  />
                </div>
              )}
            </Show>
          </TypingContext>

        </Show>
      </div>
    </div>
  );
}

const KIND_TAG: Record<CardDef['kind'], string> = {
  chart: '빈칸 채우기',
  mcq: '객관식',
  type: '주관식',
  cloze: '빈칸 채우기',
  flash: '뒤집기 카드',
};

/** Small colored label above the prompt, like a lesson step name. */
function CardTag(props: { card: CardDef; retry: boolean }) {
  const label = () =>
    props.retry ? '다시 한 번' : props.card.kind === 'chart' && props.card.fill === 'rank' ? '순위' : KIND_TAG[props.card.kind];
  return (
    <div class="kb-hide flex shrink-0 items-center gap-2 px-5 pt-1 pb-2">
      <span
        class={['grid size-4 place-items-center rounded-full', props.retry ? 'bg-wrong' : 'bg-accent']}
        aria-hidden="true"
      >
        <span class="size-1.5 rounded-full bg-on-accent/90" />
      </span>
      <span class={['text-label font-bold', props.retry ? 'text-wrong' : 'text-accent-text']}>{label()}</span>
    </div>
  );
}

export { ALL };
