/**
 * /og/<app>: the 1200x630 link preview image for an app, drawn with the app's
 * own components. Not linked anywhere; scripts/og.mjs screenshots it at build.
 * The shared frame is src/OgCard.tsx (files in routes/ become routes).
 */
import { useParams } from '@solidjs/router';
import { Show, createMemo } from 'solid-js';
import { findApp } from '../../apps/registry';
import { Chart } from '../../kit/charts/Chart';
import { ALL, chapterCards } from '../../kit/run';
import { smooth } from '../../kit/ui/smooth';
import NotFound from '../[...404]';
import { OgCard } from '../../OgCard';

export default function OgApp() {
  const params = useParams<{ app: string }>();
  const app = createMemo(() => findApp(params.app));
  return (
    <Show when={app()} fallback={<NotFound />}>
      {(a) => (
        <OgCard
          accent={a().accent}
          side={
            <div ref={smooth(56)} class="flex size-[456px] items-center justify-center overflow-hidden rounded-[56px] bg-accent-soft">
              <Show
                when={a().preview}
                fallback={<span class="text-[180px] leading-none font-bold text-accent-text">{a().title[0]}</span>}
              >
                {(spec) => (
                  <div class="w-[540px] shrink-0">
                    <Chart spec={spec()} compact />
                  </div>
                )}
              </Show>
            </div>
          }
        >
          <Show when={a().subject}>
            <p class="text-[30px] font-semibold text-accent-text">{a().subject}</p>
          </Show>
          <h1 class="mt-2 text-[80px] leading-[1.1] font-bold text-balance">{a().title}</h1>
          <Show when={a().description}>
            <p class="mt-5 line-clamp-3 text-[32px] leading-snug text-muted text-pretty">{a().description}</p>
          </Show>
          <p class="mt-6 text-[28px] font-medium text-muted tnum">
            챕터 {a().chapters.length}개, 카드 {chapterCards(a(), ALL).length}장
          </p>
        </OgCard>
      )}
    </Show>
  );
}
