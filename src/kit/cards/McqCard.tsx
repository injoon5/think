import { For, Show, createMemo, createSignal, onSettled } from 'solid-js';
import { Chart } from '../charts/Chart';
import { shuffle } from '../session';
import type { McqCard } from '../types';
import { CardHeader, Visual } from './typed';
import type { CardViewProps } from './index';

/** Pick one. Wrong picks shake and lock; the right pick advances. Keys 1–9 work on desktop. */
export function McqCardView(props: CardViewProps<McqCard>) {
  // Shuffle once per mount (each time the card is shown).
  const order = createMemo(() => shuffle(props.card.options.map((_, i) => i)));
  const [wrong, setWrong] = createSignal<number[]>([]);
  const [shaking, setShaking] = createSignal<number | null>(null);
  const [right, setRight] = createSignal(false);
  let misses = 0;

  const pick = (i: number) => {
    if (right() || wrong().includes(i)) return;
    if (i === props.card.answer) {
      setRight(true);
      props.prepareNext();
      setTimeout(() => props.done(misses === 0), 620);
    } else {
      misses++;
      setWrong((w) => [...w, i]);
      setShaking(null);
      requestAnimationFrame(() => setShaking(i));
    }
  };

  onSettled(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= order().length) {
        e.preventDefault();
        pick(order()[n - 1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <>
      <CardHeader prompt={props.card.prompt} hint={props.card.hint} />
      <Show when={props.card.chart}>
        {(chart) => (
          <Visual source={props.card.source} class="mb-3">
            <Chart spec={chart()} label={(_, text) => <span class="chart-label">{text}</span>} />
          </Visual>
        )}
      </Show>
      <div class={['grid shrink-0 gap-2.5 px-4 pb-[max(16px,var(--safe-b))]', props.card.chart ? 'grid-cols-2' : 'mt-auto grid-cols-1 sm:grid-cols-2']}>
        <For each={order()}>
          {(i, n) => {
            const state = () =>
              right() && i === props.card.answer ? 'right' : wrong().includes(i) ? 'wrong' : right() ? 'rest' : 'idle';
            return (
              <button
                type="button"
                class={['option flex min-h-14 items-center gap-3 px-3.5 py-3 text-left text-[16.5px] font-bold', { shake: shaking() === i }]}
                data-state={state()}
                disabled={state() === 'wrong' || state() === 'rest'}
                onClick={() => pick(i)}
              >
                <span class="option-key grid size-7 shrink-0 place-items-center rounded-[9px] text-[13px] font-bold tnum">
                  {n() + 1}
                </span>
                <span class="min-w-0 leading-snug">{props.card.options[i]}</span>
              </button>
            );
          }}
        </For>
      </div>
    </>
  );
}
