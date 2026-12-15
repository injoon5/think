/** Cards answered by typing into blanks (the Player's typing engine fills the Slots). */
import { For, Show } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { parseCloze } from '../define';
import { Chart } from '../charts/Chart';
import { Slot, useTyping } from '../ui/Slot';
import { Camera } from '../ui/Camera';
import type { ChartCard, ClozeCard, TypeCard } from '../types';
import type { CardViewProps } from './index';

export function CardHeader(props: { prompt: string; hint?: string; tag?: JSX.Element }) {
  return (
    <header class="shrink-0 px-5 pb-2">
      <Show when={props.tag}>
        <div class="mb-1">{props.tag}</div>
      </Show>
      <h2 class="text-[clamp(21px,6vw,26px)] leading-tight font-bold tracking-[-0.01em] text-balance">{props.prompt}</h2>
      <Show when={props.hint}>
        <p class="mt-1 text-[15px] font-medium text-muted">{props.hint}</p>
      </Show>
    </header>
  );
}

/**
 * Chart area: fills the height left above the keyboard. With `focus`, the
 * camera zooms in on that blank and follows it; without, the chart sits still.
 */
export function Visual(props: { children: JSX.Element; source?: string; class?: string; focus?: string | null }) {
  return (
    <div class={['flex min-h-0 flex-1 flex-col', props.class]}>
      <Camera focus={props.focus} source={props.source}>
        {props.children}
      </Camera>
    </div>
  );
}

export function ChartCardView(props: CardViewProps<ChartCard>) {
  const t = useTyping();
  const blanks = () => new Set(props.card.blanks);
  const hint = () => {
    if (props.card.hint) return props.card.hint;
    if (props.card.fill === 'rank') {
      const n = props.card.blanks.length;
      return props.settings.rankOrder === 'exact' ? `상위 ${n}개국을 1위부터 입력하세요` : `상위 ${n}개국을 순서 상관없이 입력하세요`;
    }
    return '빈칸을 채우세요';
  };
  return (
    <>
      <CardHeader prompt={props.card.prompt} hint={hint()} />
      <Visual source={props.card.source} focus={t?.snap()?.done ? null : (t?.snap()?.active ?? null)}>
        <Chart
          spec={props.card.chart}
          blanks={props.card.blanks}
          focus={t?.snap()?.active ?? null}
          label={(key, text) => (blanks().has(key) ? <Slot id={key} /> : <span class="chart-label">{text}</span>)}
        />
      </Visual>
    </>
  );
}

export function TypeCardView(props: CardViewProps<TypeCard>) {
  return (
    <>
      <CardHeader prompt={props.card.prompt} hint={props.card.hint} />
      <Show
        when={props.card.chart}
        fallback={
          <div class="grid flex-1 place-items-center px-5 pb-6">
            <Slot id="answer" class="text-[22px]" />
          </div>
        }
      >
        {(chart) => (
          <>
            <Visual source={props.card.source}>
              <Chart spec={chart()} />
            </Visual>
            <div class="grid shrink-0 place-items-center py-3">
              <Slot id="answer" class="text-[20px]" />
            </div>
          </>
        )}
      </Show>
    </>
  );
}

export function ClozeCardView(props: CardViewProps<ClozeCard>) {
  const parts = () => parseCloze(props.card.text);
  return (
    <>
      <CardHeader prompt={props.card.prompt} hint={props.card.hint ?? '빈칸을 채우세요'} />
      <div class="flex min-h-0 flex-1 flex-col px-3">
        <div class="overflow-y-auto px-2 py-4 text-[19px] leading-[2.4] font-medium">
          <For each={parts()}>{(p) => ('blank' in p ? <Slot id={p.blank} class="mx-0.5 align-baseline" /> : <span>{p.text}</span>)}</For>
        </div>
        <Show when={props.card.source}>
          <p class="mt-2 px-2 text-right text-[13px] text-faint">{props.card.source}</p>
        </Show>
      </div>
    </>
  );
}
