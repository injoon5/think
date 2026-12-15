import { Title } from '@solidjs/meta';
import { useNavigate, useParams } from '@solidjs/router';
import { For, Show, createMemo, useContext } from 'solid-js';
import { findApp } from '../../apps/registry';
import { Chart } from '../../kit/charts/Chart';
import { ALL, prepareRun } from '../../kit/run';
import { StudyContext } from '../../kit/store';
import { IconBack, IconPlay } from '../../kit/ui/icons';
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

  return (
    <main data-accent={props.app.accent} class="mx-auto min-h-dvh max-w-[680px] px-4 pt-[calc(var(--safe-t)+12px)] pb-16">
      <Title>{`${props.app.title} - think`}</Title>
      <a href="/" class="press -ml-1 inline-flex h-10 items-center gap-1 rounded-full pr-3 pl-2 text-[15px] font-semibold text-muted hover:text-text">
        <IconBack size={20} /> 목록
      </a>

      <section class="enter-up mt-2 px-1">
        <div>
          <Show when={props.app.subject}>
            <p class="text-[13px] font-semibold text-accent-text">{props.app.subject}</p>
          </Show>
          <h1 class="mt-0.5 text-[30px] leading-tight font-bold text-balance">{props.app.title}</h1>
          <Show when={props.app.description}>
            <p class="mt-1.5 text-[15px] text-muted text-pretty">{props.app.description}</p>
          </Show>
          <Show when={hasRank()}>
            <div class="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <span class="text-[14px] font-semibold">순위 입력</span>
              <div class="w-full max-w-[260px] min-[400px]:w-auto min-[400px]:min-w-[230px]">
                <Segmented
                  label="순위 입력 방식"
                  value={study.state.settings.rankOrder}
                  options={[
                    { value: 'exact', label: '순서대로' },
                    { value: 'any', label: '순서 무관' },
                  ]}
                  onChange={(v) => study.setRankOrder(v)}
                />
              </div>
            </div>
          </Show>
          <button type="button" class="btn btn-primary mt-6 w-full" onClick={() => start(ALL)}>
            <IconPlay size={18} /> 카드 {total()}장 모두 풀기
          </button>
        </div>
      </section>

      <ol class="mt-8 grid grid-cols-1 gap-2.5">
        <For each={props.app.chapters}>
          {(ch, i) => <ChapterRow app={props.app} chapter={ch} index={i()} onStart={() => start(ch.id)} />}
        </For>
      </ol>
    </main>
  );
}

function ChapterRow(props: { app: AppDef; chapter: ChapterDef; index: number; onStart: () => void }) {
  const study = useContext(StudyContext)!;
  const p = () => study.state.progress[props.app.slug]?.[props.chapter.id];
  const preview = () => {
    const c = props.chapter.cards[0];
    return c && 'chart' in c ? c.chart : undefined;
  };
  return (
    <li class="press-wrap enter-up" style={{ 'animation-delay': `${60 + props.index * 35}ms` }}>
      <button
        type="button"
        ref={smooth(22)}
        class="panel pressable flex w-full items-center gap-4 p-3 pr-5 text-left"
        onClick={() => props.onStart()}
      >
        <div ref={smooth(18)} class="grid size-16 shrink-0 place-items-center overflow-hidden rounded-[18px] bg-accent-soft">
          <Show when={preview()} fallback={<span class="text-[20px] font-bold text-accent-text tnum">{props.index + 1}</span>}>
            {(spec) => (
              <div class="w-[60px]">
                <Chart spec={spec()} compact />
              </div>
            )}
          </Show>
        </div>
        <div class="min-w-0 flex-1">
          <p class="truncate text-[17px] font-bold">{props.chapter.title}</p>
          <p class="mt-0.5 truncate text-[13.5px] text-muted">{props.chapter.description ?? `카드 ${props.chapter.cards.length}장`}</p>
        </div>
        <div class="flex shrink-0 flex-col items-end">
          <Show when={p()} fallback={<span class="text-[14px] font-semibold text-muted">시작</span>}>
            {(prog) => <span class="text-[17px] font-bold tnum">{Math.round(prog().best * 100)}%</span>}
          </Show>
          <span class="text-[12px] text-faint tnum">{p() ? '최고 점수' : `${props.chapter.cards.length}장`}</span>
        </div>
      </button>
    </li>
  );
}
