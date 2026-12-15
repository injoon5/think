import { Title } from '@solidjs/meta';
import { For, Show, useContext } from 'solid-js';
import { apps } from '../apps/registry';
import { Chart } from '../kit/charts/Chart';
import { StudyContext } from '../kit/store';
import type { AppDef } from '../kit';
import { smooth } from '../kit/ui/smooth';

export default function Home() {
  return (
    <main class="mx-auto min-h-dvh max-w-[1120px] px-4 pt-[calc(var(--safe-t)+28px)] pb-16 sm:px-6">
      <Title>think</Title>
      <header class="enter-up mb-7 px-2">
        <h1 class="text-[34px] leading-none font-bold">think</h1>
        <p class="mt-2 text-[15px] text-muted">카드로 외우는 미니 앱 모음</p>
      </header>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <For each={apps}>{(app, i) => <AppTile app={app} delay={i() * 50} />}</For>
      </div>
      <Show when={apps.length === 0}>
        <p class="px-2 text-muted">아직 앱이 없어요. src/apps에 추가하세요.</p>
      </Show>
    </main>
  );
}

function AppTile(props: { app: AppDef; delay: number }) {
  const study = useContext(StudyContext)!;
  const cards = () => props.app.chapters.reduce((n, c) => n + c.cards.length, 0);
  const done = () => {
    const p = study.state.progress[props.app.slug] ?? {};
    return props.app.chapters.filter((c) => (p[c.id]?.best ?? 0) >= 0.8).length;
  };
  return (
    <div class="press-wrap enter-up" style={{ 'animation-delay': `${props.delay}ms` }}>
    <a
      href={`/${props.app.slug}`}
      data-accent={props.app.accent}
      ref={smooth(28)}
      class="panel pressable flex h-full min-h-48 flex-col rounded-[28px] p-4 outline-offset-4"
    >
      <div class="flex items-center gap-4">
        {/* Concentric with the tile: 28px outer radius minus 16px padding. */}
        <div ref={smooth(12)} class="grid size-16 shrink-0 place-items-center rounded-[12px] bg-accent-soft">
          <Show when={props.app.preview} fallback={<span class="text-[24px] font-bold text-accent-text">{props.app.title[0]}</span>}>
            {(spec) => (
              <div class="w-[60px]">
                <Chart spec={spec()} compact />
              </div>
            )}
          </Show>
        </div>
        <div class="min-w-0">
          <Show when={props.app.subject}>
            <p class="text-[13px] font-semibold text-accent-text">{props.app.subject}</p>
          </Show>
          <h2 class="truncate text-[22px] leading-tight font-bold">{props.app.title}</h2>
        </div>
      </div>
      <Show when={props.app.description}>
        <p class="mt-3 text-[14.5px] leading-snug text-muted text-pretty">{props.app.description}</p>
      </Show>
      <div class="mt-auto pt-5">
        <div class="flex items-center justify-between text-[13px] font-medium text-muted tnum">
          <span>
            챕터 {props.app.chapters.length}개, 카드 {cards()}장
          </span>
          <span>
            {done()} / {props.app.chapters.length} 완료
          </span>
        </div>
        <div class="progress mt-2 h-2!">
          <div style={{ '--p': String(done() / Math.max(props.app.chapters.length, 1)) }} />
        </div>
      </div>
    </a>
    </div>
  );
}
