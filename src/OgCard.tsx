import { onSettled } from 'solid-js';
import type { JSX } from '@solidjs/web';
import type { Accent } from './kit';

/** Frame of a link preview image: text on the left, a picture on the right, the site at the bottom. */
export function OgCard(props: { accent: Accent; side: JSX.Element; children: JSX.Element; footer?: string }) {
  onSettled(() => {
    // scripts/og.mjs waits for this: fonts loaded and squircles drawn.
    void document.fonts.ready.then(() => requestAnimationFrame(() => document.documentElement.setAttribute('data-og-ready', '')));
  });
  return (
    <main data-accent={props.accent} class="flex h-[630px] w-[1200px] items-center gap-16 overflow-hidden bg-bg ps-[80px] pe-[72px]">
      <div class="flex h-full min-w-0 flex-1 flex-col pt-[84px] pb-[64px]">
        <div>{props.children}</div>
        <div class="mt-auto flex items-center gap-4">
          <img src="/favicon.svg" alt="" class="size-[52px]" />
          <span class="text-[36px] leading-none font-bold">{props.footer ?? 'think'}</span>
        </div>
      </div>
      <div class="shrink-0">{props.side}</div>
    </main>
  );
}
