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

/**
 * Pins the page while a full-screen view (the player) is open: no document
 * scroll, rubber band or pinch. With the keyboard up, iOS otherwise lets a drag
 * pan the page and resize the viewport under the layout. Elements that scroll
 * themselves (overflow auto, with something to scroll) still do. Returns the unlock.
 */
export function lockPage(): () => void {
  const root = document.documentElement;
  root.toggleAttribute('data-locked', true);
  const onMove = (e: TouchEvent) => {
    if (e.touches.length === 1) {
      for (let el = e.target as Element | null; el && el !== document.body; el = el.parentElement) {
        if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return;
      }
    }
    if (e.cancelable) e.preventDefault();
  };
  document.addEventListener('touchmove', onMove, { passive: false });
  return () => {
    root.removeAttribute('data-locked');
    document.removeEventListener('touchmove', onMove);
  };
}

/**
 * Keeps --vvh / --vv-top / --kb in sync with the visual viewport (the area above
 * the keyboard).
 *
 * iOS reports the new viewport only once the keyboard has finished sliding up,
 * so layouts would move after it. Instead, when the answer input gains focus on
 * a touch device, the keyboard's height from the last time it opened at this
 * width is applied at once, and the layout moves along with the keyboard. The
 * real viewport (or a timeout, e.g. with a hardware keyboard) settles it.
 * Closing isn't predicted: until iOS resizes the page, nothing is drawn in the
 * area the keyboard uncovers, so the layout waits for the real viewport.
 */
export function ViewportSync() {
  onSettled(() => {
    const vv = window.visualViewport;
    const root = document.documentElement;
    // With interactive-widget=resizes-content, innerHeight shrinks with the keyboard
    // too, so compare against the tallest viewport seen at this width instead.
    let tallest = 0;
    let width = 0;
    /** Keyboard height last seen at this width (0 = not seen yet). */
    let seen = 0;
    let settle: ReturnType<typeof setTimeout> | undefined;

    const apply = (h: number, top: number) => {
      root.style.setProperty('--vvh', `${Math.round(h)}px`);
      root.style.setProperty('--vv-top', `${Math.round(top)}px`);
      const open = tallest - h > 120;
      root.style.setProperty('--kb', open ? `${Math.round(tallest - h)}px` : '0px');
      root.toggleAttribute('data-keyboard', open);
      setKeyboardOpen(open);
    };
    const update = () => {
      clearTimeout(settle);
      const h = vv ? vv.height : window.innerHeight;
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        tallest = 0;
        seen = 0;
      }
      tallest = Math.max(tallest, h, window.innerHeight);
      if (tallest - h > 120) seen = tallest - h;
      apply(h, vv ? vv.offsetTop : 0);
    };
    const onFocusIn = (e: FocusEvent) => {
      if (e.target !== el || !isTouch() || !seen || window.innerWidth !== width || root.hasAttribute('data-keyboard')) return;
      apply(tallest - seen, 0);
      clearTimeout(settle);
      settle = setTimeout(update, 1200);
    };

    update();
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      clearTimeout(settle);
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      document.removeEventListener('focusin', onFocusIn);
    };
  });
  return null;
}
