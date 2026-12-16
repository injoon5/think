/**
 * SVG for marks, an HTML overlay for labels, so blanks are real elements that
 * animate and take taps. The card decides what a label shows: `label(key, text)`.
 */
import { For, Show, Switch, Match, createMemo, createSignal, onSettled } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { answerText } from '../answers';
import { type AreaChart, type Axis, type BarChart, type ChartSpec, type DonutChart, type LabelPos, type LineChart, SERIES_COLORS, type Series, type SeriesColor } from '../types';
import { BLANK_EM, DONUT, SWATCH_EM, donutFit, donutLayout, linear, monotonePath, sampleAt, ticks, type Plot } from './geometry';

const NAMED = new Set<string>(SERIES_COLORS);
const seriesColor = (c: SeriesColor) => (NAMED.has(c) ? `var(--c-${c})` : c);

/** For Camera: the laid-out chart, and everything painted in it (labels overhang the frame). */
export const FRAME_SELECTOR = '.chart-frame';
export const PAINTED_SELECTOR = 'svg > *, .chart-overlay *';

export interface ChartProps {
  spec: ChartSpec;
  /** Label content for a series or slice key. Without it, no labels. */
  label?: (key: string, text: string) => JSX.Element;
  /** Key of the active blank: its mark is emphasized. */
  focus?: string | null;
  /** Keys rendered as blanks (they get more room). */
  blanks?: readonly string[];
  /** Small and label-free, for tiles. */
  compact?: boolean;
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

function Frame(props: {
  w: number;
  h: number;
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
    if (!props.onEm) return;
    const ro = new ResizeObserver(() => {
      const width = el.offsetWidth;
      if (!width) return;
      const px = parseFloat(getComputedStyle(overlay).fontSize) || 14;
      const em = Math.round((px / (width / props.w)) * 10) / 10;
      // Ignore tiny changes: layouts that grow with em also change the frame's size.
      if (Math.abs(em - lastEm) < 0.3) return;
      lastEm = em;
      props.onEm!(em);
    });
    ro.observe(el);
    return () => ro.disconnect();
  });
  return (
    <div
      ref={el}
      class="chart-frame relative mx-auto"
      style={{
        '--ar': String(props.w / props.h),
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
/** Rough width of a label in em: Hangul is square, Latin and digits narrower. */
const textEms = (t: string) =>
  [...t].reduce((w, c) => w + (/[\u3131-\uD7A3\u4E00-\u9FFF]/.test(c) ? 1 : c === ' ' ? 0.3 : 0.6), 0);
/** Number of --slice-N colors defined in styles.css. */
const SLICE_COLORS = 8;

function Donut(props: ChartProps & { spec: DonutChart }) {
  const g = DONUT;
  const [em, setEm] = createSignal(15);
  const layout = createMemo(() => {
    // Without labels, only the ring matters.
    if (props.compact) return { geo: g, slices: donutLayout(props.spec.slices, g) };
    const blanks = new Set(props.blanks ?? []);
    const e = em();
    return donutFit(props.spec.slices, g, {
      tall: (k) => blanks.has(k),
      em: e,
      width: (i) =>
        (textEms(answerText(props.spec.slices[i].label)) + (blanks.has(props.spec.slices[i].key) ? BLANK_EM.padX : 0)) * e,
    });
  });
  const fill = (i: number, other?: boolean) => (other ? 'var(--slice-other)' : `var(--slice-${i % SLICE_COLORS})`);
  return (
    <Frame
      w={g.w}
      h={g.h}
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
                  <span
                    class={['flex items-center', { 'flex-row-reverse': s().align === 'right' }]}
                    style={{ gap: `${SWATCH_EM - 0.7}em` }}
                  >
                    <span
                      class="size-[0.7em] shrink-0 rounded-[0.2em]"
                      style={{ background: fill(s().index, slice().other) }}
                      aria-hidden="true"
                    />
                    {props.label!(s().key, answerText(slice().label))}
                  </span>
                </Show>
                {/* Outside, the value hangs below the name, lined up with its text. */}
                <span
                  class={['chart-value text-[0.92em]', s().inside ? 'mt-[0.1em]' : 'absolute top-full']}
                  style={s().inside ? undefined : { [s().align === 'right' ? 'right' : 'left']: `${SWATCH_EM}em` }}
                >
                  {fmt(slice().value)}
                </span>
              </Pin>
            );
          }}
        </For>
      </Show>
    </Frame>
  );
}

/* Cartesian charts */

/** Opacity of the marks that aren't the active blank's. */
const DIMMED = 0.5;

const COMPACT_PLOT: Plot = { w: 380, h: 240, left: 4, right: 4, top: 8, bottom: 4 };

interface SeriesLabel {
  key: string;
  text: string;
  /** The point on the series. */
  anchor: [number, number];
  /** Where the label sits: the anchor, or the end of a leader line. */
  at: [number, number];
  callout: boolean;
}

/** Places each series label: at `labels[key]` when given, else at `fallbackAt` along x. */
function seriesLabels(
  series: readonly Series[],
  labels: Readonly<Record<string, LabelPos>> | undefined,
  fallbackAt: number,
  sx: (v: number) => number,
  sy: (v: number) => number,
  yAt: (index: number, x: number) => number,
): SeriesLabel[] {
  return series.map((s, i) => {
    const pos = labels?.[s.key] ?? { at: fallbackAt };
    const anchor: [number, number] = [sx(pos.at), sy(yAt(i, pos.at))];
    return {
      key: s.key,
      text: answerText(s.label),
      anchor,
      at: pos.to ? [sx(pos.to[0]), sy(pos.to[1])] : anchor,
      callout: !!pos.to,
    };
  });
}

/** Leader lines, in the SVG under the HTML labels. */
function Leaders(props: { labels: readonly SeriesLabel[]; focus?: string | null }) {
  return (
    <For each={props.labels.filter((l) => l.callout)}>
      {(l) => <Leader from={l.at} to={l.anchor} active={props.focus === l.key} />}
    </For>
  );
}

function Labels(props: { labels: readonly SeriesLabel[]; plot: Plot; label: NonNullable<ChartProps['label']> }) {
  return (
    <For each={props.labels}>
      {(l) => (
        <Pin x={l.at[0]} y={l.at[1]} w={props.plot.w} h={props.plot.h}>
          {props.label(l.key, l.text)}
        </Pin>
      )}
    </For>
  );
}

function Axes(props: {
  plot: Plot;
  y: Axis;
  sy: (v: number) => number;
  xticks: readonly { v: number | string; x: number }[];
  xUnit?: string;
  compact?: boolean;
}) {
  const p = () => props.plot;
  return (
    <g class="tnum" font-size="13" font-weight="500" fill="var(--muted)">
      <For each={ticks(props.y.max, props.y.step)}>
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
        <Show when={props.y.unit}>
          <text x={4} y={props.sy(props.y.max) - 14} font-size="12.5">
            {props.y.unit}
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

function Area(props: ChartProps & { spec: AreaChart }) {
  const plot = (): Plot => (props.compact ? COMPACT_PLOT : { w: 380, h: 390, left: 38, right: 48, top: 64, bottom: 28 });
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
    // Unplaced labels sit mid-band, 70% along.
    const labels = seriesLabels(props.spec.series, props.spec.labels, xs[Math.floor(xs.length * 0.7)], sx, sy, (i, x) =>
      (sampleAt(xs, layers[i].lo, x) + sampleAt(xs, layers[i].hi, x)) / 2,
    );
    return { sx, sy, layers, labels };
  });
  return (
    <Frame
      w={plot().w}
      h={plot().h}
      svg={
        <>
          <Axes
            plot={plot()}
            y={props.spec.y}
            sy={geo().sy}
            xticks={(props.spec.xTicks ?? []).map((v) => ({ v, x: geo().sx(v) }))}
            xUnit={props.spec.xUnit}
            compact={props.compact}
          />
          <For each={geo().layers}>
            {(l) => (
              <polygon
                points={l.points}
                style={{
                  fill: seriesColor(l.s.color),
                  opacity: props.focus && props.focus !== l.s.key ? DIMMED : 1,
                  transition: 'opacity 200ms ease',
                }}
                stroke="var(--surface)"
                stroke-width="0.6"
                stroke-linejoin="round"
              />
            )}
          </For>
          <Show when={!props.compact && props.label}>
            <Leaders labels={geo().labels} focus={props.focus} />
          </Show>
        </>
      }
    >
      <Show when={!props.compact && props.label}>
        <Labels labels={geo().labels} plot={plot()} label={props.label!} />
      </Show>
    </Frame>
  );
}

function Line(props: ChartProps & { spec: LineChart }) {
  const plot = (): Plot => (props.compact ? COMPACT_PLOT : { w: 380, h: 380, left: 34, right: 48, top: 22, bottom: 28 });
  const geo = createMemo(() => {
    const p = plot();
    const xs = props.spec.x;
    const sx = linear(xs[0], xs[xs.length - 1], p.left, p.w - p.right);
    const sy = linear(0, props.spec.y.max, p.h - p.bottom, p.top);
    const lines = props.spec.series.map((s) => ({
      s,
      d: monotonePath(xs.map((x, i) => [sx(x), sy(s.values[i])] as [number, number])),
    }));
    const labels = seriesLabels(props.spec.series, props.spec.labels, xs[Math.floor(xs.length * 0.6)], sx, sy, (i, x) =>
      sampleAt(xs, props.spec.series[i].values, x),
    );
    return { sx, sy, lines, labels };
  });
  return (
    <Frame
      w={plot().w}
      h={plot().h}
      svg={
        <>
          <Axes
            plot={plot()}
            y={props.spec.y}
            sy={geo().sy}
            xticks={(props.spec.xTicks ?? []).map((v) => ({ v, x: geo().sx(v) }))}
            xUnit={props.spec.xUnit}
            compact={props.compact}
          />
          <Show when={!props.compact && props.label}>
            <Leaders labels={geo().labels} focus={props.focus} />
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
                  opacity: props.focus && props.focus !== l.s.key ? DIMMED : 1,
                  transition: 'opacity 200ms ease, stroke-width 200ms ease',
                }}
              />
            )}
          </For>
        </>
      }
    >
      <Show when={!props.compact && props.label}>
        <Labels labels={geo().labels} plot={plot()} label={props.label!} />
      </Show>
    </Frame>
  );
}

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
    if (props.compact) return COMPACT_PLOT;
    // Room under the axis for the year labels and the legend rows.
    const bottom = props.label ? Math.round(34 + legend().rows * BLANK_EM.row * em()) : 30;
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
      onEm={setEm}
      svg={
        <>
          <Axes
            plot={plot()}
            y={props.spec.y}
            sy={geo().sy}
            xticks={geo().bars.map((b) => ({ v: b.c, x: b.cx }))}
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
                      opacity: props.focus && props.focus !== s().key ? DIMMED : 1,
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
