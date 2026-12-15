/**
 * Camera: shows the whole chart. The 확대 button zooms in on the active blank
 * and follows it from blank to blank (and card to card) until turned off.
 * When a card is done (focus = null) it shows the whole chart again.
 *
 * The chart keeps its normal layout; the camera only sets a transform on the
 * stage, so labels, slots and leader lines all scale together.
 */
import { Show, createEffect, createSignal, onSettled } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { keepFocus } from './Slot';

/** Zoom range. The camera fills the free height first, within these bounds. */
const MIN_ZOOM = 1.2;
const MAX_ZOOM = 1.45;
/** Extra room kept around the chart (labels may overhang its frame). */
const PAD = 14;

/** 0 = centre on the blank, 1 = centre on the chart. */
const LEAN = 0.3;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Zoom is a choice that carries across cards for the whole visit. */
const [zoomPref, setZoomPref] = createSignal(false);

export function Camera(props: { focus?: string | null; source?: string; children: JSX.Element }) {
  let box!: HTMLDivElement;
  let stage!: HTMLDivElement;
  let raf = 0;
  const [size, setSize] = createSignal(0);

  onSettled(() => {
    const ro = new ResizeObserver(() => setSize((n) => n + 1));
    ro.observe(box);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  });

  const aim = (focus: string | null) => {
    const frame = stage.firstElementChild as HTMLElement | null;
    const target = focus ? stage.querySelector<HTMLElement>(`[data-blank="${CSS.escape(focus)}"]`) : null;
    if (!frame || !target) {
      stage.style.transform = '';
      return;
    }
    const W = box.clientWidth;
    const H = box.clientHeight;
    const fw = frame.offsetWidth;
    const fh = frame.offsetHeight;
    if (!fw || !fh) return;
    const s = clamp(Math.max(W / fw, H / fh), MIN_ZOOM, MAX_ZOOM);

    // Target centre in untransformed stage coordinates (works mid-transition).
    const sr = stage.getBoundingClientRect();
    const tr = target.getBoundingClientRect();
    const k = stage.offsetWidth / sr.width;
    // Lean toward the chart's centre so the camera only moves a bit and keeps context.
    const fx = lerp((tr.left + tr.width / 2 - sr.left) * k, frame.offsetLeft + fw / 2, LEAN);
    const fy = lerp((tr.top + tr.height / 2 - sr.top) * k, frame.offsetTop + fh / 2, LEAN);

    // Per axis: centre on the target, but never pan past the chart's edges.
    const axis = (V: number, c0: number, c1: number, f: number, off: number) => {
      const S = (c1 - c0) * s;
      const start = S <= V ? (V - S) / 2 : clamp(V / 2 - (f - c0) * s, V - S, 0);
      return start - c0 * s - off;
    };
    const tx = axis(W, frame.offsetLeft - PAD, frame.offsetLeft + fw + PAD, fx, stage.offsetLeft);
    const ty = axis(H, frame.offsetTop - PAD, frame.offsetTop + fh + PAD, fy, stage.offsetTop);
    stage.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${s.toFixed(3)})`;
  };

  createEffect(
    () => {
      size();
      return zoomPref() ? (props.focus ?? null) : null;
    },
    (focus) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => aim(focus));
    },
  );

  const zoomIn = () => !zoomPref();
  return (
    <>
      <div ref={box} class="camera fit-box relative min-h-0 flex-1 overflow-hidden">
        <div ref={stage} class="camera-stage px-4">
          {props.children}
        </div>
      </div>
      <div class="flex min-h-9 shrink-0 items-center justify-between gap-3 px-4">
        <Show when={props.focus !== undefined} fallback={<span />}>
          <button
            type="button"
            class="camera-toggle press flex h-8 items-center gap-1.5 rounded-full ps-2 pe-3 text-label font-bold disabled:opacity-0"
            aria-pressed={zoomPref() ? 'true' : 'false'}
            disabled={!props.focus}
            onPointerDown={keepFocus}
            onMouseDown={keepFocus}
            onClick={() => setZoomPref((v) => !v)}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="3.33"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="M15.5 15.5L20 20M7.5 10.5h6" />
              <Show when={zoomIn()}>
                <path d="M10.5 7.5v6" />
              </Show>
            </svg>
            {zoomIn() ? '확대' : '전체 보기'}
          </button>
        </Show>
        <Show when={props.source}>
          <p class="min-w-0 text-end text-caption font-medium text-pretty text-muted">{props.source}</p>
        </Show>
      </div>
    </>
  );
}
