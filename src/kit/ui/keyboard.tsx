/**
 * One <input> for the whole app. Phones open the keyboard only when focus()
 * runs inside a tap, and close it when the focused input unmounts, so this
 * input lives in the app shell and every card reads from it.
 */
import { createSignal, onSettled } from 'solid-js';

let el: HTMLInputElement | undefined;

/** Viewport loss beyond this means a keyboard, not browser chrome (px). */
const KB_MIN = 120;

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

function isTouch(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
}

export function blurAnswerInput() {
  if (el && document.activeElement === el) el.blur();
}

/** Rendered once by App. Hidden but focusable. */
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
    /** The keyboard's height was applied ahead of iOS; see onFocusIn. */
    let predicted = false;

    const apply = (h: number, top: number) => {
      root.style.setProperty('--vvh', `${Math.round(h)}px`);
      root.style.setProperty('--vv-top', `${Math.round(top)}px`);
      const open = tallest - h > KB_MIN;
      root.style.setProperty('--kb', open ? `${Math.round(tallest - h)}px` : '0px');
      root.toggleAttribute('data-keyboard', open);
      setKeyboardOpen(open);
    };
    const update = (settled = false) => {
      const h = vv ? vv.height : window.innerHeight;
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        tallest = 0;
        seen = 0;
      }
      tallest = Math.max(tallest, h, window.innerHeight);
      // While the keyboard is predicted, a reading without it comes from before it
      // slid up (the scroll back to the top on focus fires one when the page was
      // scrolled). Keep the prediction until the keyboard shows or the timeout.
      if (predicted && !settled && tallest - h <= KB_MIN) return;
      predicted = false;
      clearTimeout(settle);
      if (tallest - h > KB_MIN) seen = tallest - h;
      apply(h, vv ? vv.offsetTop : 0);
    };
    const onUpdate = () => update();
    const onFocusIn = (e: FocusEvent) => {
      if (e.target !== el || !isTouch() || !seen || window.innerWidth !== width || root.hasAttribute('data-keyboard')) return;
      apply(tallest - seen, 0);
      predicted = true;
      clearTimeout(settle);
      settle = setTimeout(() => update(true), 1200);
    };
    // Left before the keyboard came up (e.g. 그만하기 right away): drop the prediction.
    const onFocusOut = (e: FocusEvent) => {
      if (e.target === el && predicted) update(true);
    };

    update();
    vv?.addEventListener('resize', onUpdate);
    vv?.addEventListener('scroll', onUpdate);
    window.addEventListener('resize', onUpdate);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      clearTimeout(settle);
      vv?.removeEventListener('resize', onUpdate);
      vv?.removeEventListener('scroll', onUpdate);
      window.removeEventListener('resize', onUpdate);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  });
  return null;
}
