/**
 * A blank. Reads its state from the Player's typing engine via TypingContext,
 * so any card can drop <Slot id="..."/> anywhere (inside charts, inline text…).
 */
import { Show, createContext, useContext } from 'solid-js';
import type { TypingSnapshot } from '../typing';

export interface TypingView {
  snap: () => TypingSnapshot | null;
  /** Slot id currently flashing wrong (cleared after the shake). */
  wrongFlash: () => string | null;
  activate: (id: string) => void;
  /** Feedback for the last attempt or reveal; shown in place of the card's hint. */
  note: () => { text: string; tone: 'wrong' | 'info'; n: number } | null;
  /** Show the answer of the active blank (정답 보기). */
  reveal: () => void;
  canReveal: () => boolean;
}

export const TypingContext = createContext<TypingView | null>(null);

export function useTyping(): TypingView | null {
  return useContext(TypingContext);
}

/** Keep focus in the answer input when tapping UI inside the player. */
export const keepFocus = (e: PointerEvent | MouseEvent) => e.preventDefault();

export function Slot(props: { id: string; class?: string; fallback?: string }) {
  const t = useTyping();
  const slot = () => t?.snap()?.slots[props.id];
  const state = () => {
    const s = slot();
    if (!s) return 'static';
    if (s.filled) return 'filled';
    return t?.snap()?.active === props.id ? 'active' : 'empty';
  };
  const attempt = () => t?.snap()?.attempt ?? '';
  return (
    <Show when={slot()} fallback={<span class={['chart-label', props.class]}>{props.fallback}</span>}>
      {(s) => (
        <span
          class={['slot', props.class]}
          data-blank={props.id}
          data-state={state()}
          data-just={t?.snap()?.lastFilled === props.id ? '' : undefined}
          data-wrong={t?.wrongFlash() === props.id ? '' : undefined}
          role="button"
          aria-label={state() === 'filled' ? s().answer : `빈칸 ${s().placeholder ?? ''}`}
          onPointerDown={keepFocus}
          onMouseDown={keepFocus}
          onClick={() => t?.activate(props.id)}
        >
          <Show when={state() === 'filled'}>{s().answer}</Show>
          <Show when={state() === 'active'}>
            <Show
              when={attempt()}
              fallback={
                <>
                  <span class="caret" />
                  <span class="ghost">{s().revealed ? s().answer : (s().placeholder ?? '')}</span>
                </>
              }
            >
              <span class="typed">{attempt()}</span>
              <span class="caret" />
            </Show>
          </Show>
          <Show when={state() === 'empty'}>
            <span class="ghost">{s().revealed ? s().answer : (s().placeholder ?? '?')}</span>
          </Show>
        </span>
      )}
    </Show>
  );
}
