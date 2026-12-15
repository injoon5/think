import { Show, createSignal, onSettled } from 'solid-js';
import type { FlashCard } from '../types';
import type { CardViewProps } from './index';

/**
 * Flip, then self-check. Swipe right = 알았어요, left = 몰랐어요 (a quick flick is
 * enough). Keys: Space flips, ←/→ answer.
 */
export function FlashCardView(props: CardViewProps<FlashCard>) {
  const [flipped, setFlipped] = createSignal(false);
  const [leaving, setLeaving] = createSignal<0 | 1 | -1>(0);
  let card!: HTMLDivElement;
  let start: { x: number; t: number; id: number } | null = null;
  let dx = 0;

  const answer = (knew: boolean) => {
    if (leaving()) return;
    setLeaving(knew ? 1 : -1);
    props.prepareNext();
    card.style.transition = 'transform 260ms var(--ease-out), opacity 260ms ease';
    card.style.transform = `translateX(${knew ? 120 : -120}%) rotate(${knew ? 8 : -8}deg)`;
    card.style.opacity = '0';
    setTimeout(() => props.done(knew), 220);
  };

  const onDown = (e: PointerEvent) => {
    if (!flipped() || start || leaving()) return; // ignore extra fingers
    start = { x: e.clientX, t: performance.now(), id: e.pointerId };
    dx = 0;
    card.setPointerCapture(e.pointerId);
    card.style.transition = 'none';
  };
  const onMove = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return;
    dx = e.clientX - start.x;
    card.style.transform = `translateX(${dx}px) rotate(${dx / 28}deg)`;
  };
  const onUp = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return;
    const velocity = Math.abs(dx) / (performance.now() - start.t);
    start = null;
    if (Math.abs(dx) > 110 || (velocity > 0.45 && Math.abs(dx) > 24)) return answer(dx > 0);
    card.style.transition = 'transform 320ms var(--ease-out)';
    card.style.transform = '';
  };

  onSettled(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (!flipped()) setFlipped(true);
      } else if (flipped() && e.key === 'ArrowRight') answer(true);
      else if (flipped() && e.key === 'ArrowLeft') answer(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div class="flex min-h-0 flex-1 flex-col px-4 pb-[max(16px,var(--safe-b))]">
      <div
        ref={card}
        class="panel relative flex min-h-0 flex-1 touch-pan-y flex-col items-center justify-center px-6 py-8 text-center select-none"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onClick={() => !flipped() && setFlipped(true)}
      >
        <p class="text-[clamp(22px,6vw,30px)] leading-tight font-bold text-balance">{props.card.prompt}</p>
        <Show when={props.card.hint && !flipped()}>
          <p class="mt-2 text-[14px] text-muted">{props.card.hint}</p>
        </Show>
        <Show when={flipped()}>
          <div class="enter-up mt-6 w-full border-t border-line pt-6">
            <p class="text-[clamp(20px,5.4vw,26px)] font-bold text-accent-text">{props.card.back}</p>
            <Show when={props.card.detail}>
              <p class="mt-2 text-[15px] text-muted">{props.card.detail}</p>
            </Show>
          </div>
        </Show>
        <Show when={!flipped()}>
          <p class="absolute bottom-5 text-[13px] text-faint">탭해서 뒤집으세요</p>
        </Show>
      </div>
      <div class="mt-3 grid shrink-0 grid-cols-2 gap-2">
        <Show
          when={flipped()}
          fallback={
            <button type="button" class="btn btn-primary col-span-2" onClick={() => setFlipped(true)}>
              정답 보기
            </button>
          }
        >
          <button type="button" class="btn btn-secondary" onClick={() => answer(false)}>
            몰랐어요
          </button>
          <button type="button" class="btn btn-primary" onClick={() => answer(true)}>
            알았어요
          </button>
        </Show>
      </div>
    </div>
  );
}
