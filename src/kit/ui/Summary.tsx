import { For, Show, createMemo } from 'solid-js';
import type { Run } from '../run';
import type { AppDef, CardDef } from '../types';
import { IconCheck, IconRetry } from './icons';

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
  const title = () => (pct() === 100 ? '전부 맞혔어요' : pct() >= 80 ? '거의 다 왔어요' : '조금만 더 해봐요');

  return (
    <div class="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-[max(16px,var(--safe-b))]">
      <div class="enter-up mt-4 rounded-[32px] bg-tile p-2.5" style={{ 'animation-delay': '0ms' }}>
        <div class="rounded-[24px] bg-surface px-6 pt-7 pb-6">
          <p class="text-[15px] font-semibold text-muted">{title()}</p>
          <p class="mt-1 round flex items-baseline gap-1 text-[64px] leading-none font-bold tracking-[-0.03em] tnum">
            {pct()}
            <span class="text-[28px] font-semibold text-muted">%</span>
          </p>
          <div class="progress mt-5">
            <div style={{ width: `${Math.max(pct(), 4)}%` }} />
          </div>
          <div class="mt-4 flex justify-between text-[14px] text-muted tnum">
            <span>
              첫 시도 정답 <b class="font-semibold text-text">{res().perfect}</b> / {res().total}
            </span>
            <span>{time()}</span>
          </div>
        </div>
      </div>

      <Show when={missed().length}>
        <div class="enter-up mt-6" style={{ 'animation-delay': '60ms' }}>
          <p class="px-2 text-[14px] font-semibold text-muted">다시 볼 것</p>
          <div class="mt-2 flex flex-wrap gap-2">
            <For each={missed()}>
              {(c) => <span class="panel rounded-[14px] px-3.5 py-2 text-[14.5px] font-bold">{c.prompt}</span>}
            </For>
          </div>
        </div>
      </Show>

      <div class="enter-up mt-auto grid gap-2 pt-8" style={{ 'animation-delay': '120ms' }}>
        <Show when={missed().length}>
          <button type="button" class="btn btn-primary" onClick={() => props.onRetryMissed(missed())}>
            <IconRetry size={19} /> 틀린 것만 다시
          </button>
        </Show>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" class="btn btn-secondary" onClick={() => props.onRestart()}>
            처음부터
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
