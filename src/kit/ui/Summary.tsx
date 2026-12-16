import { For, Show, createMemo, createSignal, onSettled } from 'solid-js';
import type { Run } from '../run';
import type { AppDef, CardDef } from '../types';
import { IconCheck, IconRetry } from './icons';
import { Roll } from './Roll';
import { smooth } from './smooth';

export function Summary(props: {
  app: AppDef;
  chapter: string;
  run: Run;
  onRetryMissed: (cards: CardDef[]) => void;
  onRestart: () => void;
  onExit: () => void;
}) {
  const res = createMemo(() => props.run.session.result());
  const pct = () => (res().total ? Math.round((res().perfect / res().total) * 100) : 0);
  const missed = () => res().missed.map((i) => props.run.cards[i]);
  const time = () => {
    const s = Math.round(res().ms / 1000);
    return s < 60 ? `${s}초` : `${Math.floor(s / 60)}분 ${s % 60}초`;
  };
  // The score rolls up from 0 once the card is on screen.
  const [shown, setShown] = createSignal(0);
  onSettled(() => {
    const t = setTimeout(() => setShown(pct()), 180);
    return () => clearTimeout(t);
  });
  const title = () =>
    pct() === 100 ? '모두 처음에 맞혔어요' : missed().length ? '틀린 카드를 다시 풀어 보세요' : '모두 맞혔어요';

  return (
    <div class="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 pb-[max(16px,var(--safe-b))]">
      <div class="enter-up mt-4" style={{ 'animation-delay': '0ms' }}>
        <div ref={smooth(28)} class="panel rounded-[28px] px-6 pt-7 pb-6">
          <p class="text-body font-semibold text-muted">{title()}</p>
          <p class="mt-1 round flex items-baseline gap-1 text-[64px] leading-none font-bold tracking-[-0.02em] tnum">
            <Roll value={shown()} trend={1} />
            <span class="text-[28px] font-semibold text-muted">%</span>
          </p>
          <div class="progress mt-5">
            <div style={{ '--p': String(Math.max(shown(), 4) / 100) }} />
          </div>
          <div class="mt-4 flex justify-between text-label text-muted tnum">
            <span>
              처음에 맞힌 카드 <b class="font-semibold text-text">{res().perfect}</b> / {res().total}
            </span>
            <span>{time()}</span>
          </div>
        </div>
      </div>

      <Show when={missed().length}>
        <div class="enter-up mt-6" style={{ 'animation-delay': '100ms' }}>
          <p class="px-2 text-label font-semibold text-muted">틀린 카드</p>
          <div class="mt-2 flex flex-wrap gap-2">
            <For each={missed()}>
              {(c) => <span class="panel rounded-[14px] px-3.5 py-2 text-body font-bold">{c.prompt}</span>}
            </For>
          </div>
        </div>
      </Show>

      <div class="enter-up mt-auto grid gap-3 pt-8" style={{ 'animation-delay': '200ms' }}>
        <Show when={missed().length}>
          <button type="button" class="btn btn-primary" onClick={() => props.onRetryMissed(missed())}>
            <IconRetry size={19} /> 틀린 카드만 다시 풀기
          </button>
        </Show>
        <div class="grid grid-cols-2 gap-3">
          <button type="button" class="btn btn-secondary" onClick={() => props.onRestart()}>
            처음부터 다시
          </button>
          <button
            type="button"
            class={['btn', missed().length ? 'btn-secondary' : 'btn-primary']}
            onClick={() => props.onExit()}
          >
            <Show when={!missed().length}>
              <IconCheck size={19} />
            </Show>
            끝내기
          </button>
        </div>
      </div>
    </div>
  );
}
