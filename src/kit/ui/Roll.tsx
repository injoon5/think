/**
 * A number (or short text) whose changed glyphs roll to their new value, via
 * Scritto's <scritto-text> element (@scritto/core, MIT). The official Solid
 * wrapper targets Solid 1, so this is a small Solid 2 version of it.
 *
 *   <Roll value={pos()} />
 */
import '@scritto/core';
import '@scritto/core/ssr.css';
import { createEffect } from 'solid-js';
import type { JSX } from '@solidjs/web';

type ScrittoEl = HTMLElement & {
  update(v: string | number, withAnimation?: boolean): void;
  setOptions(o: { trend?: -1 | 0 | 1; transition?: { duration?: number } }): void;
};

declare module '@solidjs/web' {
  namespace JSX {
    interface IntrinsicElements {
      'scritto-text': JSX.HTMLAttributes<HTMLElement>;
    }
  }
}

export function Roll(props: {
  value: string | number;
  /** 1 rolls up, -1 down, 0 (default) reads the direction from the numbers. */
  trend?: -1 | 0 | 1;
  class?: string;
}): JSX.Element {
  let el: ScrittoEl | undefined;
  let first = true;
  createEffect(
    () => [props.value, props.trend] as const,
    ([value, trend]) => {
      if (!el) return;
      el.setOptions({ trend: trend ?? 0, transition: { duration: 420 } });
      // The first value just appears; later changes roll.
      el.update(value, !first);
      first = false;
    },
  );
  return <scritto-text ref={(e: HTMLElement) => (el = e as ScrittoEl)} class={props.class} role="img" aria-label={String(props.value)} />;
}
