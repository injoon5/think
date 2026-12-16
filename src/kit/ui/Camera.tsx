/**
 * Camera: frames a chart in the space it has, and follows the active blank.
 *
 * The chart is laid out once, at the size it gets with the keyboard down (the
 * stage adds the keyboard's height back, see --kb), and never re-lays out when
 * the keyboard opens or closes. Everything after that is one transform on the
 * stage: translate + scale, so labels, slots and leader lines move together on
 * the compositor.
 *
 * - Overview (keyboard down, no blank, or the card is done): the whole chart,
 *   labels included, fits the box.
 * - Follow (keyboard up and a blank is active): the chart fills the box's width
 *   at no less than its laid-out size and pans to keep the blank in view.
 * - Drag: when the chart overflows the box, a finger pans it 1:1, with rubber
 *   banding past the edges and a fling on release. Any drag is interruptible.
 *
 * The box (what is measured) and the clip (what is shown) are separate, so the
 * chart can bleed under the keyboard while it slides (see `bleed`).
 */
import { createEffect, onSettled } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { FRAME_SELECTOR, PAINTED_SELECTOR } from '../charts/Chart';
import { keyboardOpen } from './keyboard';
import { blankSelector } from './Slot';

/** Room kept between the chart's outermost label and the box edge (px on screen). */
const MARGIN = 10;
/** Upper bound for the follow zoom. */
const MAX_ZOOM = 1.6;
/** 0 = centre on the blank, 1 = centre on the chart. */
const LEAN = 0.2;
/** Movement before a press becomes a drag (px). */
const SLOP = 6;
const AIM_MS = 420;
/** Right after mount the chart may still settle (fonts, legend rows): no motion then. */
const SETTLE_MS = 250;
const EASE_AIM = 'cubic-bezier(0.32, 0.72, 0, 1)';
/** Decelerating curve for flings and snap-backs; its start slope is ~1/0.2 = 5. */
const EASE_FLING = 'cubic-bezier(0.2, 1, 0.4, 1)';
const FLING_SLOPE = 5;
/** How far a fling carries per unit of release velocity (ms). */
const FLING_REACH = 110;

interface Pose {
  x: number;
  y: number;
  s: number;
}
interface Fit extends Pose {
  /** Allowed translate range per axis at scale s (min === max when the axis fits). */
  xr: [number, number];
  yr: [number, number];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** iOS-style rubber band: the further past the edge, the less it follows. */
const rubber = (over: number, dim: number) => (1 - 1 / ((Math.abs(over) * 0.55) / dim + 1)) * dim * Math.sign(over);
const band = (v: number, [lo, hi]: [number, number], dim: number) =>
  v < lo ? lo + rubber(v - lo, dim) : v > hi ? hi + rubber(v - hi, dim) : v;

export function Camera(props: {
  focus?: string | null;
  /**
   * Let the chart show below the box, under the keyboard, so the keyboard slides
   * over (and off) a whole chart. Only when nothing sits below the camera.
   */
  bleed?: boolean;
  children: JSX.Element;
}) {
  let box!: HTMLDivElement;
  let stage!: HTMLDivElement;
  /** Last pose handed to the stage (the transition's end value). */
  let pose: Pose = { x: 0, y: 0, s: 1 };
  let mountedAt = 0;
  let lastTop: number | null = null;
  let dragging = false;
  /** An aim came in mid-drag; it runs when the finger lifts. */
  let missed = false;
  /** What to frame, from the tracked effect below: the active blank while the keyboard is up. */
  let follow: string | null = null;

  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** The pose on screen right now, mid-transition included. */
  const current = (): Pose => {
    const t = getComputedStyle(stage).transform;
    if (!t || t === 'none') return { x: 0, y: 0, s: 1 };
    const m = new DOMMatrixReadOnly(t);
    return { x: m.e, y: m.f, s: m.a };
  };

  /** `lead`: start the transition this far in, so a fling keeps moving on the frame the finger lifts. */
  const put = (p: Pose, ms = 0, ease = EASE_AIM, lead = 0) => {
    const same = p.x === pose.x && p.y === pose.y && p.s === pose.s;
    pose = p;
    if (same && ms) return; // already heading there
    stage.style.transition = ms && !reduced() ? `transform ${Math.round(ms)}ms ${ease} ${-lead}ms` : 'none';
    stage.style.transform = `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px, 0) scale(${p.s.toFixed(4)})`;
  };

  /** Stop any transition where it is, so the next move starts from what's on screen. */
  const freeze = () => {
    const now = current();
    put(now);
    void stage.offsetWidth; // flush, so a transition set next starts from here
    return now;
  };

  /** Where the camera should be: chart bounds (labels included) and the blank, in stage coordinates. */
  const fit = (): Fit | null => {
    const W = box.clientWidth;
    const H = box.clientHeight;
    const frame = stage.querySelector<HTMLElement>(FRAME_SELECTOR);
    if (!W || !H || !frame || !stage.offsetWidth) return null;

    const sr = stage.getBoundingClientRect();
    const k = sr.width / stage.offsetWidth || 1;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    // Painted marks and labels, not the frame: labels overhang it, and reserved room (legend rows) may sit empty.
    for (const el of frame.querySelectorAll(PAINTED_SELECTOR)) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      x0 = Math.min(x0, r.left);
      y0 = Math.min(y0, r.top);
      x1 = Math.max(x1, r.right);
      y1 = Math.max(y1, r.bottom);
    }
    const local = (cx: number, cy: number) => [(cx - sr.left) / k, (cy - sr.top) / k] as const;
    const [c0x, c0y] = local(x0, y0);
    const [c1x, c1y] = local(x1, y1);
    const cw = c1x - c0x;
    const ch = c1y - c0y;
    if (!(cw > 0 && ch > 0)) return null;

    const focusEl = follow ? stage.querySelector<HTMLElement>(blankSelector(follow)) : null;
    const contain = Math.min((W - 2 * MARGIN) / cw, (H - 2 * MARGIN) / ch);
    const cover = Math.max((W - 2 * MARGIN) / cw, (H - 2 * MARGIN) / ch);
    const s = focusEl ? Math.min(cover, Math.max(contain, 1), MAX_ZOOM) : Math.min(contain, 1);

    let fx = (c0x + c1x) / 2;
    let fy = (c0y + c1y) / 2;
    if (focusEl) {
      const r = focusEl.getBoundingClientRect();
      const [tx, ty] = local(r.left + r.width / 2, r.top + r.height / 2);
      fx = lerp(tx, fx, LEAN);
      fy = lerp(ty, fy, LEAN);
    }

    // Per axis: place the chart at `at` of the free room if it fits; else centre on the focus without passing an edge.
    const axis = (V: number, c0: number, c1: number, f: number, at: number) => {
      const S = (c1 - c0) * s;
      if (S <= V - 2 * MARGIN) {
        const t = (V - S) * at - c0 * s;
        return { t, r: [t, t] as [number, number] };
      }
      const r: [number, number] = [V - MARGIN - c1 * s, MARGIN - c0 * s];
      return { t: clamp(V / 2 - f * s, r[0], r[1]), r };
    };
    const ax = axis(W, c0x, c1x, fx, 0.5);
    // A little above centre reads as centred under the card header.
    const ay = axis(H, c0y, c1y, fy, 0.42);
    return { x: ax.t, y: ay.t, s, xr: ax.r, yr: ay.r };
  };

  const aim = (animate = true) => {
    if (dragging) {
      missed = true;
      return;
    }
    const f = fit();
    if (!f) return;
    put(f, animate && performance.now() - mountedAt > SETTLE_MS ? AIM_MS : 0);
  };

  onSettled(() => {
    mountedAt = performance.now();
    lastTop = box.getBoundingClientRect().top;
    aim(false);

    const ro = new ResizeObserver(() => {
      // The box moved (e.g. the card tag hid when the keyboard opened): keep the
      // chart where it was on screen, then glide to the new aim.
      const top = box.getBoundingClientRect().top;
      if (lastTop !== null && Math.abs(top - lastTop) > 0.5 && performance.now() - mountedAt > SETTLE_MS) {
        const now = freeze();
        put({ ...now, y: now.y + (lastTop - top) });
        void stage.offsetWidth;
      }
      lastTop = top;
      aim();
    });
    ro.observe(box);
    ro.observe(stage);
    const frame = stage.querySelector(FRAME_SELECTOR);
    if (frame) ro.observe(frame);

    /* Drag to pan ------------------------------------------------------- */
    let id: number | null = null;
    let sx = 0;
    let sy = 0;
    let base: Pose = pose;
    let range: Fit | null = null;
    let trail: { t: number; x: number; y: number }[] = [];
    let swallowClick = 0;

    const onDown = (e: PointerEvent) => {
      if (id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      // Keep focus (and the phone keyboard) on the answer input.
      e.preventDefault();
      id = e.pointerId;
      sx = e.clientX;
      sy = e.clientY;
      swallowClick = 0;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      if (!dragging) {
        if (Math.hypot(e.clientX - sx, e.clientY - sy) < SLOP) return;
        range = fit();
        // Nothing to pan when the whole chart is in view.
        if (!range || (range.xr[0] === range.xr[1] && range.yr[0] === range.yr[1])) {
          id = null;
          return;
        }
        dragging = true;
        missed = false;
        base = freeze();
        sx = e.clientX;
        sy = e.clientY;
        trail = [];
        box.setPointerCapture(e.pointerId);
      }
      const r = range!;
      put({
        s: base.s,
        x: r.xr[0] === r.xr[1] ? base.x : band(base.x + e.clientX - sx, r.xr, box.clientWidth),
        y: r.yr[0] === r.yr[1] ? base.y : band(base.y + e.clientY - sy, r.yr, box.clientHeight),
      });
      const t = e.timeStamp;
      trail.push({ t, x: e.clientX, y: e.clientY });
      while (trail.length > 2 && t - trail[0].t > 80) trail.shift();
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = null;
      if (!dragging) return;
      dragging = false;
      swallowClick = performance.now();
      if (missed) {
        missed = false;
        return aim();
      }
      const r = range!;
      // Release velocity (px/ms) over the last ~80 ms; a pause before lifting means no fling.
      const a = trail[0];
      const b = trail[trail.length - 1];
      const dt = a && b ? b.t - a.t : 0;
      const fresh = b && e.timeStamp - b.t < 60;
      const vx = dt > 0 && fresh && e.type === 'pointerup' ? (b.x - a.x) / dt : 0;
      const vy = dt > 0 && fresh && e.type === 'pointerup' ? (b.y - a.y) / dt : 0;
      const from = pose;
      const to = {
        s: from.s,
        x: clamp(from.x + vx * FLING_REACH, r.xr[0], r.xr[1]),
        y: clamp(from.y + vy * FLING_REACH, r.yr[0], r.yr[1]),
      };
      const dist = Math.hypot(to.x - from.x, to.y - from.y);
      if (dist < 0.5) return;
      const speed = Math.hypot(vx, vy);
      // Match the curve's opening speed to the finger's, so the hand-off doesn't jolt.
      const ms = speed > 0.05 ? clamp((FLING_SLOPE * dist) / speed, 220, 650) : 380;
      put(to, ms, EASE_FLING, speed > 0.05 ? 16 : 0);
    };
    // A drag that ends on a blank must not also activate it.
    const onClick = (e: MouseEvent) => {
      if (swallowClick && performance.now() - swallowClick < 400) {
        e.preventDefault();
        e.stopPropagation();
      }
      swallowClick = 0;
    };

    box.addEventListener('pointerdown', onDown);
    box.addEventListener('pointermove', onMove);
    box.addEventListener('pointerup', onUp);
    box.addEventListener('pointercancel', onUp);
    box.addEventListener('click', onClick, true);
    return () => {
      ro.disconnect();
      box.removeEventListener('pointerdown', onDown);
      box.removeEventListener('pointermove', onMove);
      box.removeEventListener('pointerup', onUp);
      box.removeEventListener('pointercancel', onUp);
      box.removeEventListener('click', onClick, true);
    };
  });

  createEffect(
    () => (keyboardOpen() ? (props.focus ?? null) : null),
    (f) => {
      follow = f;
      if (mountedAt) aim();
    },
  );

  return (
    <div ref={box} class="camera relative min-h-0 flex-1">
      <div class={['camera-clip', { bleed: props.bleed }]}>
        <div ref={stage} class="camera-stage px-4">
          {props.children}
        </div>
      </div>
    </div>
  );
}
