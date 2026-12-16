/** A blank. Any card can place <Slot id="..."/> anywhere: in a chart, in text. */
import { Show, createContext, useContext } from 'solid-js';
import type { TypingSnapshot } from '../typing';

export interface Note {
  text: string;
  tone: 'wrong' | 'info';
  /** Changes with every note, so the same text animates in again. */
  n: number;
}

export interface TypingView {
  snap: () => TypingSnapshot | null;
  /** Slot that is shaking after a wrong attempt. */
  wrongFlash: () => string | null;
  activate: (id: string) => void;
  /** Feedback for the last attempt or reveal, shown in place of the hint. */
  note: () => Note | null;
  reveal: () => void;
  canReveal: () => boolean;
}

export const TypingContext = createContext<TypingView | null>(null);

export function useTyping(): TypingView | null {
  return useContext(TypingContext);
}

/** A view that only shows `snap`: taps and reveals do nothing. */
export const staticTyping = (snap: () => TypingSnapshot | null): TypingView => ({
  snap,
  wrongFlash: () => null,
  activate: () => {},
  note: () => null,
  reveal: () => {},
  canReveal: () => false,
});

export const blankSelector = (id: string) => `[data-blank="${CSS.escape(id)}"]`;

/** Keeps focus (and the phone keyboard) on the answer input when a control is tapped. */
export const keepFocus = (e: PointerEvent | MouseEvent) => e.preventDefault();

export function Slot(props: { id: string; class?: string }) {
  const t = useTyping();
  const slot = () => t?.snap()?.slots[props.id];
  const state = () => {
    const s = slot();
    if (s?.filled) return 'filled';
    return t?.snap()?.active === props.id ? 'active' : 'empty';
  };
  const attempt = () => t?.snap()?.attempt ?? '';
  return (
    <Show when={slot()}>
      {(s) => (
        <span
          class={['slot', props.class]}
          data-blank={props.id}
          data-state={state()}
          data-just={t?.snap()?.lastFilled === props.id ? '' : undefined}
          data-wrong={t?.wrongFlash() === props.id ? '' : undefined}
          role="button"
          aria-label={state() === 'filled' ? s().answer : `빈칸 ${s().placeholder ?? ''}`.trim()}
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
