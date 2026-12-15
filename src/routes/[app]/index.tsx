import { Title } from '@solidjs/meta';
import { useNavigate, useParams } from '@solidjs/router';
import { For, Show, createMemo, createSignal, useContext } from 'solid-js';
import { findApp } from '../../apps/registry';
import { Chart } from '../../kit/charts/Chart';
import { ALL, prepareRun, selectionKey } from '../../kit/run';
import { StudyContext } from '../../kit/store';
import { IconBack, IconCheck, IconPlay } from '../../kit/ui/icons';
import { Segmented } from '../../kit/ui/Segmented';
import { smooth } from '../../kit/ui/smooth';
import type { AppDef, ChapterDef } from '../../kit';
import NotFound from '../[...404]';

export default function AppPage() {
  const params = useParams<{ app: string }>();
  const app = createMemo(() => findApp(params.app));
  return (
    <Show when={app()} fallback={<NotFound />}>
      {(a) => <AppView app={a()} />}
    </Show>
  );
}

function AppView(props: { app: AppDef }) {
  const study = useContext(StudyContext)!;
  const navigate = useNavigate();
  const hasRank = createMemo(() => props.app.chapters.some((c) => c.cards.some((k) => k.kind === 'chart' && k.fill === 'rank')));
  const total = createMemo(() => props.app.chapters.reduce((n, c) => n + c.cards.length, 0));

  // Built inside the tap so the keyboard can open before the first card shows.
  const start = (chapter: string) => {
    prepareRun(props.app, chapter, study.state.settings);
    navigate(`/${props.app.slug}/${chapter}`);
  };

  // Picking several chapters to play as one shuffled run.
  const [picking, setPicking] = createSignal(false);
  const [picked, setPicked] = createSignal<readonly string[]>([]);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const pickedChapters = () => props.app.chapters.filter((c) => picked().includes(c.id));
  const pickedCards = () => pickedChapters().reduce((n, c) => n + c.cards.length, 0);
  const stopPicking = () => {
    setPicking(false);
    setPicked([]);
  };
  const startPicked = () => {
    const ids = pickedChapters().map((c) => c.id);
    if (ids.length) start(selectionKey(ids));
  };

  return (
    <main data-accent={props.app.accent} class="mx-auto min-h-dvh max-w-[680px] px-4 pt-[calc(var(--safe-t)+12px)] pb-16">
      <Title>{`${props.app.title} - think`}</Title>
      <a href="/" class="press -ms-1 inline-flex h-10 items-center gap-1 rounded-full ps-2 pe-3 text-body font-semibold text-muted hover:text-text">
        <IconBack size={18} weight="semibold" /> 목록
      </a>

      <section class="enter-up mt-2 px-1">
        <div>
          <Show when={props.app.subject}>
            <p class="text-caption font-semibold text-accent-text">{props.app.subject}</p>
          </Show>
          <h1 class="mt-0.5 text-[30px] leading-tight font-bold text-balance">{props.app.title}</h1>
          <Show when={props.app.description}>
            <p class="mt-1.5 text-body text-muted text-pretty">{props.app.description}</p>
          </Show>
          <Show when={hasRank()}>
            <div class="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <span class="text-label font-semibold">순서</span>
              <div class="w-full max-w-[260px] min-[400px]:w-auto min-[400px]:min-w-[230px]">
                <Segmented
                  label="순서"
                  value={study.state.settings.rankOrder}
                  options={[
                    { value: 'exact', label: '순서대로' },
                    { value: 'any', label: '랜덤 순서' },
                  ]}
                  onChange={(v) => study.setRankOrder(v)}
                />
              </div>
            </div>
          </Show>
          <div class="mt-6 grid gap-2">
            <button type="button" class="btn btn-primary w-full" disabled={picking()} onClick={() => start(ALL)}>
              <IconPlay size={18} /> 카드 {total()}장 모두 풀기
            </button>
            <button
              type="button"
              class="btn btn-secondary w-full"
              aria-pressed={picking() ? 'true' : 'false'}
              onClick={() => (picking() ? stopPicking() : setPicking(true))}
            >
              {picking() ? '고르기 취소' : '챕터 골라서 풀기'}
            </button>
          </div>
        </div>
      </section>

      <Show when={picking()}>
        <p class="swap-in mt-7 px-1 text-body font-semibold text-muted">풀 챕터를 고르세요</p>
      </Show>
      <ol class={['enter-up grid grid-cols-1 gap-2.5', picking() ? 'mt-3' : 'mt-8']} style={{ 'animation-delay': '100ms' }}>
        <For each={props.app.chapters}>
          {(ch, i) => (
            <ChapterRow
              app={props.app}
              chapter={ch}
              index={i()}
              picking={picking()}
              picked={picked().includes(ch.id)}
              onTap={() => (picking() ? toggle(ch.id) : start(ch.id))}
            />
          )}
        </For>
      </ol>

      <Show when={picking()}>
        {/* Room for the bar below, so the last chapter can scroll above it. */}
        <div class="h-24" />
        <div class="enter-up fixed inset-x-0 bottom-0 z-10 border-t border-line bg-bg/90 px-4 pt-3 pb-[max(12px,var(--safe-b))] backdrop-blur-md">
          <div class="mx-auto max-w-[648px]">
            <button type="button" class="btn btn-primary w-full" disabled={!picked().length} onClick={startPicked}>
              <IconPlay size={18} />
              {picked().length ? `챕터 ${picked().length}개 풀기 (카드 ${pickedCards()}장)` : '챕터를 하나 이상 고르세요'}
            </button>
          </div>
        </div>
      </Show>
    </main>
  );
}

function ChapterRow(props: {
  app: AppDef;
  chapter: ChapterDef;
  index: number;
  /** Selection mode: a tap toggles the chapter instead of starting it. */
  picking: boolean;
  picked: boolean;
  onTap: () => void;
}) {
  const study = useContext(StudyContext)!;
  const p = () => study.state.progress[props.app.slug]?.[props.chapter.id];
  const preview = () => {
    const c = props.chapter.cards[0];
    return c && 'chart' in c ? c.chart : undefined;
  };
  return (
    <li class="press-wrap">
      <button
        type="button"
        ref={smooth(24)}
        class={['panel pressable flex w-full items-center gap-4 p-3 pe-5 text-start', { 'bg-accent-soft!': props.picked }]}
        aria-pressed={props.picking ? (props.picked ? 'true' : 'false') : undefined}
        onClick={() => props.onTap()}
      >
        {/* Concentric with the row: 24px outer radius minus 12px padding and the 1px border. */}
        <div
          ref={smooth(11)}
          class={['grid size-16 shrink-0 place-items-center overflow-hidden rounded-[11px]', props.picked ? 'bg-surface' : 'bg-accent-soft']}
        >
          <Show when={preview()} fallback={<span class="text-[20px] font-bold text-accent-text tnum">{props.index + 1}</span>}>
            {(spec) => (
              <div class="w-[60px]">
                <Chart spec={spec()} compact />
              </div>
            )}
          </Show>
        </div>
        <div class="min-w-0 flex-1">
          <p class="text-title leading-snug font-bold text-balance">{props.chapter.title}</p>
          <p class="mt-0.5 line-clamp-2 text-label leading-snug text-muted">{props.chapter.description ?? `카드 ${props.chapter.cards.length}장`}</p>
        </div>
        <Show
          when={!props.picking}
          fallback={
            <span
              class={[
                'grid size-7 shrink-0 place-items-center rounded-full border-2 transition-colors duration-150',
                props.picked ? 'border-accent bg-accent text-on-accent' : 'border-line-strong',
              ]}
              aria-hidden="true"
            >
              <Show when={props.picked}>
                <IconCheck size={16} />
              </Show>
            </span>
          }
        >
          <div class="flex shrink-0 flex-col items-end">
            <Show when={p()} fallback={<span class="text-label font-semibold text-muted">시작</span>}>
              {(prog) => <span class="text-title font-bold tnum">{Math.round(prog().best * 100)}%</span>}
            </Show>
            <span class="text-caption text-muted tnum">{p() ? '최고 점수' : `${props.chapter.cards.length}장`}</span>
          </div>
        </Show>
      </button>
    </li>
  );
}
