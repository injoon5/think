/**
 * /preview/<app>: every card of an app on one page, with blanks shown empty or
 * filled. Use it to check chart layouts and label collisions after editing content.
 */
import { Title } from '@solidjs/meta';
import { useParams } from '@solidjs/router';
import { For, Show, createMemo, createSignal, useContext } from 'solid-js';
import { Dynamic } from '@solidjs/web';
import { findApp } from '../../apps/registry';
import { Vocab } from '../../kit/answers';
import { cardView, typingPlan } from '../../kit/cards';
import { StudyContext } from '../../kit/store';
import { TypingEngine, type TypingSnapshot } from '../../kit/typing';
import { Segmented } from '../../kit/ui/Segmented';
import { TypingContext } from '../../kit/ui/Slot';
import type { CardDef, StudySettings } from '../../kit';
import NotFound from '../[...404]';

export default function Preview() {
  const params = useParams<{ app: string }>();
  const app = createMemo(() => findApp(params.app));
  const study = useContext(StudyContext)!;
  const [mode, setMode] = createSignal<'empty' | 'filled'>('filled');
  return (
    <Show when={app()} fallback={<NotFound />}>
      {(a) => (
        <main data-accent={a().accent} class="mx-auto max-w-[1280px] px-4 py-6">
          <Title>{`미리보기 - ${a().title}`}</Title>
          <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h1 class="text-[24px] font-bold">
              {a().title} <span class="text-muted">미리보기</span>
            </h1>
            <div class="flex gap-2">
              <Segmented
                label="빈칸"
                value={mode()}
                options={[
                  { value: 'filled', label: '정답' },
                  { value: 'empty', label: '빈칸' },
                ]}
                onChange={setMode}
              />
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
          <For each={a().chapters}>
            {(ch) => (
              <section class="mb-10">
                <h2 class="mb-3 text-[18px] font-bold">
                  {ch.title} <span class="text-label font-medium text-muted">{ch.id}</span>
                </h2>
                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <For each={ch.cards}>
                    {(card) => <PreviewCard card={card} settings={study.state.settings} filled={mode() === 'filled'} />}
                  </For>
                </div>
              </section>
            )}
          </For>
        </main>
      )}
    </Show>
  );
}

function PreviewCard(props: { card: CardDef; settings: StudySettings; filled: boolean }) {
  const snap = createMemo((): TypingSnapshot | null => {
    const plan = typingPlan(props.card, props.settings);
    if (!plan) return null;
    const s = new TypingEngine(plan.blanks, plan.mode, new Vocab()).snapshot();
    if (props.filled) for (const id of s.order) s.slots[id].filled = true;
    return { ...s, active: props.filled ? null : s.active };
  });
  return (
    <div class="flex h-[560px] flex-col overflow-hidden rounded-[28px] bg-bg pt-4 outline outline-line">
      <p class="px-5 pb-1 text-[11px] text-faint">{props.card.id}</p>
      <TypingContext value={{ snap, wrongFlash: () => null, activate: () => {}, note: () => null, reveal: () => {}, canReveal: () => false }}>
        <Dynamic component={cardView(props.card)} card={props.card} settings={props.settings} done={() => {}} prepareNext={() => {}} />
      </TypingContext>
    </div>
  );
}
