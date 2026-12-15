/** Pure chart geometry. Units are SVG viewBox units. */
import type { Slice } from '../types';

export const TAU = Math.PI * 2;

/** Angle 0 = 12 o'clock, increasing clockwise. */
export function polar(cx: number, cy: number, radius: number, angle: number): [number, number] {
  return [cx + radius * Math.sin(angle), cy - radius * Math.cos(angle)];
}

export function arcPath(cx: number, cy: number, R: number, r: number, a0: number, a1: number): string {
  const sweep = a1 - a0;
  if (sweep >= TAU - 1e-6) {
    // Full ring: two half arcs each way.
    const [ox, oy] = polar(cx, cy, R, 0);
    const [ix, iy] = polar(cx, cy, r, 0);
    return `M${ox} ${oy}A${R} ${R} 0 1 1 ${cx} ${cy + R}A${R} ${R} 0 1 1 ${ox} ${oy}M${ix} ${iy}A${r} ${r} 0 1 0 ${cx} ${cy + r}A${r} ${r} 0 1 0 ${ix} ${iy}Z`;
  }
  const large = sweep > Math.PI ? 1 : 0;
  const [x0, y0] = polar(cx, cy, R, a0);
  const [x1, y1] = polar(cx, cy, R, a1);
  const [x2, y2] = polar(cx, cy, r, a1);
  const [x3, y3] = polar(cx, cy, r, a0);
  const f = (n: number) => Math.round(n * 100) / 100;
  return `M${f(x0)} ${f(y0)}A${R} ${R} 0 ${large} 1 ${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}A${r} ${r} 0 ${large} 0 ${f(x3)} ${f(y3)}Z`;
}

export interface DonutGeom {
  w: number;
  h: number;
  cx: number;
  cy: number;
  R: number;
  r: number;
}

export const DONUT: DonutGeom = {
  w: 380,
  h: 320,
  cx: 190,
  cy: 160,
  R: 106,
  r: 50,
};

export interface SliceLayout {
  key: string;
  index: number;
  path: string;
  a0: number;
  a1: number;
  mid: number;
  pct: number;
  inside: boolean;
  /** Label anchor. */
  x: number;
  y: number;
  align: 'center' | 'left' | 'right';
  /** Unit vector for the "lift" of a focused slice. */
  dx: number;
  dy: number;
}

/**
 * Lays out slices clockwise from 12 o'clock. Big slices get labels inside; small
 * ones get outside labels (with a colour swatch), spread so they don't collide.
 * `tall` marks labels that need more room (blanks render taller than text).
 */
export function donutLayout(
  slices: readonly Slice[],
  g: DonutGeom = DONUT,
  opts: {
    insideMin?: number;
    /** Keys rendered as blanks: their label is a taller pill. */
    tall?: (key: string) => boolean;
    /** Overlay font size in viewBox units, as rendered (labels are sized in px, not units). */
    em?: number;
    /** Label width in viewBox units. A label goes inside only if it fits along its slice. */
    width?: (index: number) => number;
  } = {},
): SliceLayout[] {
  const insideMin = opts.insideMin ?? 0.1;
  const total = slices.reduce((a, s) => a + s.value, 0) || 1;
  let a = 0;
  const out: SliceLayout[] = slices.map((s, index) => {
    const pct = s.value / total;
    const a0 = a;
    const a1 = a + pct * TAU;
    a = a1;
    const mid = (a0 + a1) / 2;
    const arc = ((g.R + g.r) / 2) * pct * TAU;
    const inside = pct >= insideMin && (opts.width?.(index) ?? 0) <= arc * 1.05;
    const [x, y] = polar(g.cx, g.cy, inside ? (g.R + g.r) / 2 : g.R + 16, mid);
    const right = Math.sin(mid) >= 0;
    return {
      key: s.key,
      index,
      path: arcPath(g.cx, g.cy, g.R, g.r, a0, a1),
      a0,
      a1,
      mid,
      pct,
      inside,
      x,
      y,
      align: inside ? 'center' : right ? 'left' : 'right',
      dx: Math.sin(mid),
      dy: -Math.cos(mid),
    };
  });

  // Outside labels, per side of the ring: spread vertically so they don't collide,
  // then put each on a circle just outside the ring at its new height, so a label
  // never overlaps the ring and labels near the top or bottom get the most room.
  // A label's name is centred on its y; the value hangs below the name.
  const orbit = g.R + 16;
  const em = opts.em ?? 15;
  const nameH = (o: SliceLayout) => (opts.tall?.(o.key) ? 2.35 : 1.15) * em;
  const valueH = 1.1 * em;
  const above = (o: SliceLayout) => nameH(o) / 2;
  const below = (o: SliceLayout) => nameH(o) / 2 + valueH;
  const pad = 0.3 * em;
  for (const onRight of [true, false]) {
    // A label on the right side of the ring extends rightward (align "left").
    const items = out.filter((o) => !o.inside && (o.align === 'left') === onRight).sort((p, q) => p.y - q.y);
    const need = (upper: SliceLayout, lower: SliceLayout) => below(upper) + pad + above(lower);
    for (let i = 1; i < items.length; i++) {
      const min = items[i - 1].y + need(items[i - 1], items[i]);
      if (items[i].y < min) items[i].y = min;
    }
    // Pull back up if the stack ran off the bottom, then keep the top in the frame.
    for (let i = items.length - 1; i >= 0; i--) {
      const limit = i === items.length - 1 ? g.h - below(items[i]) : items[i + 1].y - need(items[i], items[i + 1]);
      if (items[i].y > limit) items[i].y = limit;
    }
    // Each label sits on a circle just outside the ring at its height. Labels
    // pushed into a touching stack share one column so the stack reads as a list.
    const outward = onRight ? Math.max : Math.min;
    const lxs = items.map((o) => {
      o.y = Math.max(above(o) + 2, o.y);
      const dy = o.y - g.cy;
      const half = Math.sqrt(Math.max(0, orbit * orbit - dy * dy));
      return onRight ? g.cx + Math.max(half, 8) : g.cx - Math.max(half, 8);
    });
    for (let i = 0; i < items.length; ) {
      let j = i + 1;
      while (j < items.length && items[j].y - items[j - 1].y <= need(items[j - 1], items[j]) + 0.5) j++;
      if (j - i > 1) {
        const col = outward(...lxs.slice(i, j));
        for (let k = i; k < j; k++) lxs[k] = col;
      }
      i = j;
    }
    items.forEach((o, i) => {
      o.x = lxs[i];
    });
  }
  return out;
}

/**
 * donutLayout, then moves (and if needed shrinks) the ring until every outside
 * label fits inside the frame. Long names on one side push the ring the other way.
 */
export function donutFit(
  slices: readonly Slice[],
  g: DonutGeom = DONUT,
  opts: Parameters<typeof donutLayout>[2] & {
    width: (index: number) => number;
  },
): { geo: DonutGeom; slices: SliceLayout[] } {
  const margin = 2;
  let geo = g;
  let out = donutLayout(slices, geo, opts);
  for (let pass = 0; pass < 4; pass++) {
    // Extent of the ring and its outside labels.
    let lo = geo.cx - geo.R;
    let hi = geo.cx + geo.R;
    for (const o of out) {
      if (o.inside) continue;
      // Outside labels carry a swatch (~1.05em) in front of the name.
      const w = opts.width(o.index) + 1.05 * (opts.em ?? 15);
      if (o.align === 'right') lo = Math.min(lo, o.x - w);
      else hi = Math.max(hi, o.x + w);
    }
    const left = -lo - margin; // > 0: overflows the left edge by this much
    const right = hi - g.w - margin;
    if (left <= 0 && right <= 0) break;
    const shrink = Math.max(0, (left + right) / 2);
    const R = Math.max(g.R * 0.75, geo.R - shrink);
    geo = { ...geo, cx: geo.cx + (left - right) / 2, R, r: (g.r * R) / g.R };
    out = donutLayout(slices, geo, opts);
  }
  return { geo, slices: out };
}

/* ------------------------------------------------------------------------ */
/* Cartesian                                                                 */
/* ------------------------------------------------------------------------ */

export interface Plot {
  w: number;
  h: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export function linear(d0: number, d1: number, r0: number, r1: number) {
  const k = (r1 - r0) / (d1 - d0 || 1);
  return (v: number) => r0 + (v - d0) * k;
}

export function ticks(max: number, step: number): number[] {
  const out: number[] = [];
  for (let v = 0; v <= max + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

/** Value of a series at x (linear interpolation between samples). */
export function sampleAt(xs: readonly number[], ys: readonly number[], x: number): number {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) {
    if (x <= xs[i]) {
      const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
      return ys[i - 1] + (ys[i] - ys[i - 1]) * t;
    }
  }
  return ys[ys.length - 1];
}

/** Smooth-ish path through points (monotone cubic keeps lines from overshooting). */
export function monotonePath(pts: readonly [number, number][]): string {
  const n = pts.length;
  if (n < 2) return '';
  const f = (v: number) => Math.round(v * 100) / 100;
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0]);
    m.push((pts[i + 1][1] - pts[i][1]) / (dx[i] || 1));
  }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++)
    t.push(
      m[i - 1] * m[i] <= 0
        ? 0
        : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]),
    );
  t.push(m[n - 2]);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${f(pts[i][0] + h)} ${f(pts[i][1] + h * t[i])} ${f(pts[i + 1][0] - h)} ${f(pts[i + 1][1] - h * t[i + 1])} ${f(pts[i + 1][0])} ${f(pts[i + 1][1])}`;
  }
  return d;
}
