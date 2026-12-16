/** A few 24px stroke icons, drawn to match the rounded type. */
import type { JSX } from '@solidjs/web';

/**
 * `weight` matches the stroke to the text beside the icon, in rendered pixels:
 * semibold labels get 2px, bold labels and standalone icons 2.5px, at any size.
 */
type P = { class?: string; size?: number; weight?: 'semibold' | 'bold' };

const STROKE = { semibold: 2, bold: 2.5 };

function Icon(props: P & { children: JSX.Element }) {
  const size = () => props.size ?? 20;
  return (
    <svg
      width={size()}
      height={size()}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width={(STROKE[props.weight ?? 'bold'] * 24) / size()}
      stroke-linecap="round"
      stroke-linejoin="round"
      class={props.class}
      aria-hidden="true"
    >
      {props.children}
    </svg>
  );
}

export const IconClose = (p: P) => (
  <Icon {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);
export const IconBack = (p: P) => (
  <Icon {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Icon>
);
export const IconCheck = (p: P) => (
  <Icon {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Icon>
);
export const IconRetry = (p: P) => (
  <Icon {...p}>
    <path d="M4 12a8 8 0 1 0 2.4-5.7" />
    <path d="M4 4v4.5h4.5" />
  </Icon>
);
export const IconPlay = (p: P) => (
  <Icon {...p}>
    <path d="M8 5.5v13l10-6.5z" fill="currentColor" />
  </Icon>
);
