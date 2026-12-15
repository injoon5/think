/**
 * Chart renderer: SVG for marks, an HTML overlay for labels (so blanks are real
 * elements that can animate and receive taps). Charts never decide what a label
 * shows; the card passes `label(key, text)`.
 */
import { For, Show, Switch, Match, createMemo, createSignal, onSettled } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { answerText } from '../answers';
import type { AreaChart, BarChart, ChartSpec, DonutChart, LineChart, SeriesColor } from '../types';
import { DONUT, donutFit, linear, monotonePath, sampleAt, ticks, type Plot } from './geometry';

const NAMED = new Set(['blue', 'amber', 'slate', 'pink', 'teal', 'coral', 'green', 'violet', 'sand']);
export const seriesColor = (c: SeriesColor) => (NAMED.has(c) ? `var(--c-${c})` : c);

export interface ChartProps {
  spec: ChartSpec;
  /** Label content for a series/slice key. Omit for an unlabeled preview. */
  label?: (key: string, text: string) => JSX.Element;
  /** Key of the active blank: its mark is emphasized. */
  focus?: string | null;
  /** Keys rendered as blanks (they get more room). */
  blanks?: readonly string[];
  /** Small, label-free rendering (home tiles). */
  compact?: boolean;
  class?: string;
}

export function Chart(props: ChartProps) {
  return (
    <Switch>
      <Match when={props.spec.type === 'donut'}>
        <Donut {...props} spec={props.spec as DonutChart} />
      </Match>
      <Match when={props.spec.type === 'area'}>
        <Area {...props} spec={props.spec as AreaChart} />
      </Match>
      <Match when={props.spec.type === 'line'}>
        <Line {...props} spec={props.spec as LineChart} />
      </Match>
      <Match when={props.spec.type === 'bar'}>
        <Bar {...props} spec={props.spec as BarChart} />
      </Match>
    </Switch>
  );
}

/* ------------------------------------------------------------------------ */
/* Frame + overlay pins                                                      */
/* ------------------------------------------------------------------------ */

function Frame(props: {
  w: number;
  h: number;
  class?: string;
  svg: JSX.Element;
  children?: JSX.Element;
  label?: string;
  /** Reports the overlay font size in viewBox units whenever the frame resizes. */
  onEm?: (em: number) => void;
}) {
  let el!: HTMLDivElement;
  let overlay!: HTMLDivElement;
  let lastEm = 0;
  onSettled(() => {
    const ro = new ResizeObserver(() => {
      const width = el.offsetWidth;
      if (!width || !props.onEm) return;
      const px = parseFloat(getComputedStyle(overlay).fontSize) || 14;
      const em = Math.round((px / (width / props.w)) * 10) / 10;
      // Ignore tiny changes: layouts that grow with em also change the frame's size.
      if (Math.abs(em - lastEm) < 0.3) return;
      lastEm = em;
      props.onEm(em);
    });
    ro.observe(el);
    return () => ro.disconnect();
  });
  return (
    <div
      ref={el}
      class={['chart-frame relative mx-auto', props.class]}
      style={{
        '--ar': `${props.w} / ${props.h}`,
        '--arn': String(props.w / props.h),
      }}
      role="img"
      aria-label={props.label}
    >
      <svg viewBox={`0 0 ${props.w} ${props.h}`} class="absolute inset-0 size-full overflow-visible" aria-hidden="true">
        {props.svg}
      </svg>
      <div ref={overlay} class="chart-overlay absolute inset-0">
        {props.children}
      </div>
    </div>
  );
}

function Pin(props: { x: number; y: number; w: number; h: number; align?: 'center' | 'left' | 'right'; children: JSX.Element }) {
  const t = () =>
    props.align === 'left' ? 'translate(0,-50%)' : props.align === 'right' ? 'translate(-100%,-50%)' : 'translate(-50%,-50%)';
  return (
    <div
      class={[
        'absolute flex flex-col',
        props.align === 'right'
          ? 'items-end text-right'
          : props.align === 'left'
            ? 'items-start text-left'
            : 'items-center text-center',
      ]}
      style={{
        left: `${(props.x / props.w) * 100}%`,
        top: `${(props.y / props.h) * 100}%`,
        transform: t(),
      }}
    >
      {props.children}
    </div>
  );
}

const fmt = (n: number) => n.toFixed(1);
/** Rough rendered width of a label in em: Hangul is square, Latin and digits narrower. */
const textEms = (t: string) =>
  [...t].reduce((w, c) => w + (/[\u3131-\uD7A3\u4E00-\u9FFF]/.test(c) ? 1 : c === ' ' ? 0.3 : 0.6), 0);
/** Number of --slice-N colors defined in styles.css. */
const SLICE_COLORS = 8;

/* ------------------------------------------------------------------------ */
/* Donut                                                                     */
/* ------------------------------------------------------------------------ */

function Donut(props: ChartProps & { spec: DonutChart }) {
  const g = DONUT;
  const [em, setEm] = createSignal(15);
  const layout = createMemo(() => {
    const blanks = new Set(props.blanks ?? []);
    const e = em();
    return donutFit(props.spec.slices, g, {
      tall: (k) => blanks.has(k),
      insideMin: props.compact ? 2 : 0.1,
      em: e,
      // A blank is a pill: its padding adds ~1.3em.
      width: (i) =>
        props.compact
          ? 0
          : (textEms(answerText(props.spec.slices[i].label)) + (blanks.has(props.spec.slices[i].key) ? 1.3 : 0)) * e,
    });
  });
  const fill = (i: number, other?: boolean) => (other ? 'var(--slice-other)' : `var(--slice-${i % SLICE_COLORS})`);
  return (
    <Frame
      w={g.w}
      h={g.h}
      class={props.class}
      label={props.spec.center}
      onEm={setEm}
      svg={
        <>
          <For each={layout().slices} keyed={(s) => s.key}>
            {(s) => {
              const slice = () => props.spec.slices[s().index];
              return (
                <g
                  style={{
                    transform: props.focus === s().key ? `translate(${s().dx * 7}px, ${s().dy * 7}px)` : 'translate(0,0)',
                    transition: 'transform 260ms var(--ease-out)',
                  }}
                >
                  <path d={s().path} style={{ fill: fill(s().index, slice().other) }} stroke="var(--bg)" stroke-width="2.5" stroke-linejoin="round" />
                  <Show when={props.focus === s().key}>
                    <path d={s().path} fill="none" stroke="var(--text)" stroke-width="2.5" stroke-linejoin="round" />
                  </Show>
                </g>
              );
            }}
          </For>
          <Show when={props.spec.center && !props.compact}>
            <text
              x={layout().geo.cx}
              y={layout().geo.cy}
              text-anchor="middle"
              dominant-baseline="central"
              font-size="15"
              font-weight="700"
              fill="var(--text)"
            >
              {props.spec.center}
            </text>
          </Show>
        </>
      }
    >
      <Show when={props.label && !props.compact}>
        <For each={layout().slices} keyed={(s) => s.key}>
          {(s) => {
            const slice = () => props.spec.slices[s().index];
            return (
              <Pin x={s().x} y={s().y} w={g.w} h={g.h} align={s().align}>
                <Show when={!s().inside} fallback={props.label!(s().key, answerText(slice().label))}>
                  {/* Outside: a swatch on the ring side ties the name to its slice. */}
                  <span class={['flex items-center gap-[0.35em]', { 'flex-row-reverse': s().align === 'right' }]}>
                    <span
                      class="size-[0.7em] shrink-0 rounded-[0.2em]"
                      style={{ background: fill(s().index, slice().other) }}
                      aria-hidden="true"
                    />
                    {props.label!(s().key, answerText(slice().label))}
                  </span>
                </Show>
                <Show when={props.spec.values !== false}>
                  <span
                    class={[
                      'chart-value text-[0.92em]',
                      // Outside: hang below the name, lined up with its text.
                      {
                        'absolute top-full': !s().inside,
                        'right-[1.05em]': !s().inside && s().align === 'right',
                        'left-[1.05em]': !s().inside && s().align === 'left',
                      },
                    ]}
                  >
                    {fmt(slice().value)}
                  </span>
                </Show>
              </Pin>
            );
          }}
        </For>
      </Show>
    </Frame>
  );
}

/* ------------------------------------------------------------------------ */
/* Shared cartesian bits                                                     */
/* ------------------------------------------------------------------------ */

function Axes(props: {
  plot: Plot;
  ymax: number;
  ystep: number;
  sy: (v: number) => number;
  xticks: readonly { v: number | string; x: number }[];
  unit?: string;
  xUnit?: string;
  compact?: boolean;
}) {
  const p = () => props.plot;
  return (
    <g class="tnum" font-size="13" font-weight="500" fill="var(--muted)">
      <For each={ticks(props.ymax, props.ystep)}>
        {(v) => (
          <>
            <line
              x1={p().left}
              x2={p().w - p().right}
              y1={props.sy(v)}
              y2={props.sy(v)}
              stroke={v === 0 ? 'var(--line-strong)' : 'var(--line)'}
              stroke-width="1"
            />
            <Show when={!props.compact}>
              <text x={p().left - 7} y={props.sy(v)} text-anchor="end" dominant-baseline="central">
                {v}
              </text>
            </Show>
          </>
        )}
      </For>
      <Show when={!props.compact}>
        <For each={props.xticks} keyed={(t) => String(t.v)}>
          {(t) => (
            <text x={t().x} y={p().h - p().bottom + 21} text-anchor="middle">
              {t().v}
            </text>
          )}
        </For>
        <Show when={props.unit}>
          <text x={4} y={props.sy(props.ymax) - 14} font-size="12.5">
            {props.unit}
          </text>
        </Show>
        <Show when={props.xUnit}>
          <text x={p().w} y={p().h - p().bottom + 21} text-anchor="end" font-size="12.5">
            {props.xUnit}
          </text>
        </Show>
      </Show>
    </g>
  );
}

function Leader(props: { from: [number, number]; to: [number, number]; active?: boolean }) {
  return (
    <>
      <line
        x1={props.from[0]}
        y1={props.from[1]}
        x2={props.to[0]}
        y2={props.to[1]}
        stroke={props.active ? 'var(--accent)' : 'var(--muted)'}
        stroke-width={props.active ? 1.5 : 1}
        style={{ transition: 'stroke 180ms ease' }}
      />
      <circle cx={props.to[0]} cy={props.to[1]} r="2.2" fill={props.active ? 'var(--accent)' : 'var(--text)'} />
    </>
  );
}

/* ------------------------------------------------------------------------ */
/* Stacked area                                                              */
/* ------------------------------------------------------------------------ */

function Area(props: ChartProps & { spec: AreaChart }) {
  const plot = (): Plot =>
    props.compact
      ? { w: 380, h: 240, left: 4, right: 4, top: 8, bottom: 4 }
      : { w: 380, h: 390, left: 38, right: 48, top: 64, bottom: 28 };
  const geo = createMemo(() => {
    const p = plot();
    const xs = props.spec.x;
    const sx = linear(xs[0], xs[xs.length - 1], p.left, p.w - p.right);
    const sy = linear(0, props.spec.y.max, p.h - p.bottom, p.top);
    const base = xs.map(() => 0);
    const layers = props.spec.series.map((s) => {
      const lo = [...base];
      const hi = lo.map((v, i) => v + s.values[i]);
      hi.forEach((v, i) => (base[i] = v));
      const top = xs.map((x, i) => `${sx(x).toFixed(2)},${sy(hi[i]).toFixed(2)}`);
      const bottom = xs.map((x, i) => `${sx(x).toFixed(2)},${sy(lo[i]).toFixed(2)}`).reverse();
      return { s, lo, hi, points: [...top, ...bottom].join(' ') };
    });
    const labels = layers.map(({ s, lo, hi }) => {
      const pos = props.spec.labels?.[s.key] ?? {
        at: xs[Math.floor(xs.length * 0.7)],
      };
      const mid = (sampleAt(xs, lo, pos.at) + sampleAt(xs, hi, pos.at)) / 2;
      const anchor: [number, number] = [sx(pos.at), sy(mid)];
      const at: [number, number] = pos.to ? [sx(pos.to[0]), sy(pos.to[1])] : anchor;
      return {
        key: s.key,
        text: answerText(s.label),
        anchor,
        at,
        callout: !!pos.to,
      };
    });
    return { sx, sy, layers, labels };
  });
  const dim = (key: string) => (props.focus && props.focus !== key ? 0.55 : 1);
  return (
    <Frame
      w={plot().w}
      h={plot().h}
      class={props.class}
      svg={
        <>
          <Axes
            plot={plot()}
            ymax={props.spec.y.max}
            ystep={props.spec.y.step}
            sy={geo().sy}
            xticks={(props.spec.xTicks ?? []).map((v) => ({
              v,
              x: geo().sx(v),
            }))}
            unit={props.spec.y.unit}
            xUnit={props.spec.xUnit}
            compact={props.compact}
          />
          <For each={geo().layers}>
            {(l) => (
              <polygon
                points={l.points}
                style={{
                  fill: seriesColor(l.s.color),
                  opacity: dim(l.s.key),
                  transition: 'opacity 200ms ease',
                }}
                stroke="var(--surface)"
                stroke-width="0.6"
                stroke-linejoin="round"
              />
            )}
          </For>
          <Show when={!props.compact && props.label}>
            <For each={geo().labels.filter((l) => l.callout)}>
              {(l) => <Leader from={l.at} to={l.anchor} active={props.focus === l.key} />}
            </For>
          </Show>
        </>
      }
    >
      <Show when={props.label && !props.compact}>
        <For each={geo().labels}>
          {(l) => (
            <Pin x={l.at[0]} y={l.at[1]} w={plot().w} h={plot().h}>
              {props.label!(l.key, l.text)}
            </Pin>
          )}
        </For>
      </Show>
    </Frame>
  );
}

/* ------------------------------------------------------------------------ */
/* Lines                                                                     */
/* ------------------------------------------------------------------------ */

function Line(props: ChartProps & { spec: LineChart }) {
  const plot = (): Plot =>
    props.compact
      ? { w: 380, h: 240, left: 4, right: 4, top: 8, bottom: 4 }
      : { w: 380, h: 380, left: 34, right: 48, top: 22, bottom: 28 };
  const geo = createMemo(() => {
    const p = plot();
    const xs = props.spec.x;
    const sx = linear(xs[0], xs[xs.length - 1], p.left, p.w - p.right);
    const sy = linear(0, props.spec.y.max, p.h - p.bottom, p.top);
    const lines = props.spec.series.map((s) => ({
      s,
      d: monotonePath(xs.map((x, i) => [sx(x), sy(s.values[i])] as [number, number])),
    }));
    const labels = props.spec.series.map((s) => {
      const pos = props.spec.labels?.[s.key] ?? {
        at: xs[Math.floor(xs.length * 0.6)],
      };
      const anchor: [number, number] = [sx(pos.at), sy(sampleAt(xs, s.values, pos.at))];
      const at: [number, number] = pos.to ? [sx(pos.to[0]), sy(pos.to[1])] : anchor;
      return {
        key: s.key,
        text: answerText(s.label),
        anchor,
        at,
        callout: !!pos.to,
      };
    });
    return { sx, sy, lines, labels };
  });
  return (
    <Frame
      w={plot().w}
      h={plot().h}
      class={props.class}
      svg={
        <>
          <Axes
            plot={plot()}
            ymax={props.spec.y.max}
            ystep={props.spec.y.step}
            sy={geo().sy}
            xticks={(props.spec.xTicks ?? []).map((v) => ({
              v,
              x: geo().sx(v),
            }))}
            unit={props.spec.y.unit}
            xUnit={props.spec.xUnit}
            compact={props.compact}
          />
          <Show when={!props.compact && props.label}>
            <For each={geo().labels.filter((l) => l.callout)}>
              {(l) => <Leader from={l.at} to={l.anchor} active={props.focus === l.key} />}
            </For>
          </Show>
          <For each={geo().lines}>
            {(l) => (
              <path
                d={l.d}
                fill="none"
                stroke-linecap="round"
                stroke-linejoin="round"
                style={{
                  stroke: seriesColor(l.s.color),
                  'stroke-width': props.focus === l.s.key ? '4' : props.compact ? '5' : '2.6',
                  opacity: props.focus && props.focus !== l.s.key ? 0.4 : 1,
                  transition: 'opacity 200ms ease, stroke-width 200ms ease',
                }}
              />
            )}
          </For>
        </>
      }
    >
      <Show when={props.label && !props.compact}>
        <For each={geo().labels}>
          {(l) => (
            <Pin x={l.at[0]} y={l.at[1]} w={plot().w} h={plot().h}>
              {props.label!(l.key, l.text)}
            </Pin>
          )}
        </For>
      </Show>
    </Frame>
  );
}

/* ------------------------------------------------------------------------ */
/* Stacked bars with legend                                                  */
/* ------------------------------------------------------------------------ */

function Bar(props: ChartProps & { spec: BarChart }) {
  const [em, setEm] = createSignal(15);
  /** Legend: two columns; a long name takes a whole row and short ones pack around it (grid dense). */
  const legend = createMemo(() => {
    const items = props.spec.series.map((s) => ({ s, wide: textEms(answerText(s.label)) > 6.5 }));
    const wide = items.filter((i) => i.wide).length;
    return { items, rows: wide + Math.ceil((items.length - wide) / 2) };
  });
  const PLOT_H = 290;
  const plot = (): Plot => {
    if (props.compact) return { w: 380, h: 240, left: 4, right: 4, top: 8, bottom: 4 };
    // Room under the axis for the year labels and the legend rows (a blank pill is ~2.3em).
    const bottom = props.label ? Math.round(34 + legend().rows * 2.75 * em()) : 30;
    return { w: 380, h: PLOT_H + 26 + bottom, left: 38, right: 34, top: 26, bottom };
  };
  const geo = createMemo(() => {
    const p = plot();
    const n = props.spec.categories.length;
    const band = (p.w - p.left - p.right) / n;
    const bw = Math.min(band * 0.66, 46);
    const sy = linear(0, props.spec.y.max, p.h - p.bottom, p.top);
    const bars = props.spec.categories.map((c, i) => {
      const cx = p.left + band * (i + 0.5);
      let acc = 0;
      const segs = props.spec.series.map((s) => {
        const y0 = sy(acc);
        acc += s.values[i];
        const y1 = sy(acc);
        return { key: s.key, color: s.color, x: cx - bw / 2, y: y1, h: Math.max(y0 - y1, 0) };
      });
      return { c, cx, segs };
    });
    return { sy, bars, bw };
  });
  return (
    <Frame
      w={plot().w}
      h={plot().h}
      class={props.class}
      onEm={setEm}
      svg={
        <>
          <Axes
            plot={plot()}
            ymax={props.spec.y.max}
            ystep={props.spec.y.step}
            sy={geo().sy}
            xticks={geo().bars.map((b) => ({ v: b.c, x: b.cx }))}
            unit={props.spec.y.unit}
            xUnit={props.spec.xUnit}
            compact={props.compact}
          />
          <For each={geo().bars} keyed={(b) => String(b.c)}>
            {(b) => (
              <For each={b().segs} keyed={(s) => s.key}>
                {(s) => (
                  <rect
                    x={s().x}
                    y={s().y}
                    width={geo().bw}
                    height={s().h}
                    rx="4"
                    stroke="var(--bg)"
                    stroke-width="1.5"
                    style={{
                      fill: seriesColor(s().color),
                      opacity: props.focus && props.focus !== s().key ? 0.4 : 1,
                      transition: 'opacity 200ms ease',
                    }}
                  />
                )}
              </For>
            )}
          </For>
        </>
      }
    >
      <Show when={props.label && !props.compact}>
        <div
          class="absolute inset-x-0 grid grid-flow-row-dense grid-cols-2 gap-x-3 gap-y-[0.45em]"
          style={{
            top: `${((plot().h - plot().bottom + 32) / plot().h) * 100}%`,
            'padding-left': `${(plot().left / plot().w) * 100}%`,
            'padding-right': `${(12 / plot().w) * 100}%`,
          }}
        >
          <For each={legend().items}>
            {(it) => (
              <div class={['flex min-w-0 items-center gap-[0.45em]', { 'col-span-2': it.wide }]}>
                <span
                  class="size-[0.85em] shrink-0 rounded-[0.25em]"
                  style={{
                    background: seriesColor(it.s.color),
                    'box-shadow': props.focus === it.s.key ? '0 0 0 2px var(--bg), 0 0 0 3.5px var(--accent)' : 'none',
                  }}
                />
                {props.label!(it.s.key, answerText(it.s.label))}
              </div>
            )}
          </For>
        </div>
      </Show>
    </Frame>
  );
}
