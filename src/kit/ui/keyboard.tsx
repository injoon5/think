/**
 * One <input> for the whole app.
 *
 * Mobile browsers only open the keyboard when focus() runs inside a user gesture,
 * and close it as soon as the focused input unmounts. So the answer input lives
 * in the app shell and never unmounts: a tap on "시작" focuses it, then every card
 * in the session reads from the same element and the keyboard stays open.
 */
import { createSignal, onSettled } from 'solid-js';

let el: HTMLInputElement | undefined;

/** True while a phone keyboard covers part of the screen. */
const [keyboardOpen, setKeyboardOpen] = createSignal(false);
export { keyboardOpen };

export function answerInput(): HTMLInputElement | undefined {
  return el;
}

/** Call synchronously inside a tap/click handler so the phone keyboard opens. */
export function focusAnswerInput() {
  if (!el) return;
  // A focus() outside a gesture (e.g. on page load) can leave the input focused
  // with no keyboard. Re-focusing inside the tap brings the keyboard up.
  if (document.activeElement === el && !document.documentElement.hasAttribute('data-keyboard')) el.blur();
  if (document.activeElement !== el) el.focus({ preventScroll: true });
}

/** True when a touch keyboard is (probably) the input method. */
export function isTouch(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
}

export function blurAnswerInput() {
  if (el && document.activeElement === el) el.blur();
}

export function clearAnswerInput() {
  if (el) el.value = '';
}

/** Rendered once by App. Visually hidden but focusable (not display:none). */
export function AnswerInput() {
  onSettled(() => {
    // iOS scrolls the page to reveal a focused input; keep the page still.
    const onFocus = () => requestAnimationFrame(() => window.scrollTo(0, 0));
    el?.addEventListener('focus', onFocus);
    return () => el?.removeEventListener('focus', onFocus);
  });
  return (
    <input
      ref={(node) => (el = node)}
      id="answer-input"
      aria-label="정답 입력"
      type="text"
      inputmode="text"
      enterkeyhint="next"
      autocomplete="off"
      autocorrect="off"
      autocapitalize="off"
      spellcheck="false"
      // 16px avoids iOS zoom-on-focus. It sits at the top edge so iOS never scrolls to reach it.
      style={{
        position: 'fixed',
        top: 'var(--vv-top)',
        left: '0',
        width: '2px',
        height: '2px',
        opacity: '0',
        'font-size': '16px',
        border: '0',
        padding: '0',
        'pointer-events': 'none',
        'caret-color': 'transparent',
        color: 'transparent',
        background: 'transparent',
      }}
    />
  );
}

/** Keeps --vvh / --vv-top in sync with the visual viewport (the area above the keyboard). */
export function ViewportSync() {
  onSettled(() => {
    const vv = window.visualViewport;
    const root = document.documentElement;
    // With interactive-widget=resizes-content, innerHeight shrinks with the keyboard
    // too, so compare against the tallest viewport seen at this width instead.
    let tallest = 0;
    let width = 0;
    const update = () => {
      const h = vv ? vv.height : window.innerHeight;
      const top = vv ? vv.offsetTop : 0;
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        tallest = 0;
      }
      tallest = Math.max(tallest, h, window.innerHeight);
      root.style.setProperty('--vvh', `${Math.round(h)}px`);
      root.style.setProperty('--vv-top', `${Math.round(top)}px`);
      const open = tallest - h > 120;
      root.toggleAttribute('data-keyboard', open);
      setKeyboardOpen(open);
    };
    update();
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    return () => {
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  });
  return null;
}
