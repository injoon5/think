/** /og: the link preview image for the home screen. See og/[app].tsx. */
import { For, Show } from 'solid-js';
import { apps } from '../../apps/registry';
import { Chart } from '../../kit/charts/Chart';
import { smooth } from '../../kit/ui/smooth';
import { OgCard } from '../../OgCard';

export default function OgHome() {
  return (
    <OgCard
      accent="blue"
      footer="think.ij5.dev"
      side={
        <div class="grid w-[456px] gap-5">
          <For each={apps.slice(0, 3)}>
            {(app) => (
              <div data-accent={app.accent} ref={smooth(32)} class="panel flex items-center gap-5 rounded-[32px] p-4">
                <div ref={smooth(16)} class="grid size-24 shrink-0 place-items-center rounded-[16px] bg-accent-soft">
                  <Show when={app.preview} fallback={<span class="text-[36px] font-bold text-accent-text">{app.title[0]}</span>}>
                    {(spec) => (
                      <div class="w-[88px]">
                        <Chart spec={spec()} compact />
                      </div>
                    )}
                  </Show>
                </div>
                <div class="min-w-0">
                  <Show when={app.subject}>
                    <p class="text-[20px] font-semibold text-accent-text">{app.subject}</p>
                  </Show>
                  <p class="truncate text-[30px] leading-tight font-bold">{app.title}</p>
                </div>
              </div>
            )}
          </For>
        </div>
      }
    >
      <h1 class="text-[96px] leading-none font-bold">think</h1>
      <p class="mt-6 text-[40px] leading-snug text-muted text-pretty">카드로 외우는 미니 앱 모음</p>
    </OgCard>
  );
}
