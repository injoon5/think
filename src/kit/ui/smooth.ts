/**
 * Smooth (squircle) corners via Lisse (@lisse/core, MIT). Adapted from the
 * `smoothCorners` action in @lisse/svelte for Solid 2: use it as a ref,
 *
 *   <div class="panel" ref={smooth(24)}>…</div>
 *
 * The element is clipped to a squircle; its CSS `border` and `box-shadow` are
 * read once at mount and redrawn as SVG that follows the curve (the parent gets
 * `position: relative` to hold that overlay). So use it on surfaces whose border
 * and shadow don't change with state. Background colour changes are fine.
 *
 * Unlike the original, it sets no `data-slot` / `data-state` attributes: the
 * kit uses those names for blanks and options.
 */
import { onSettled } from 'solid-js';
import {
  DEFAULT_SHADOW,
  createDropShadow,
  createSvgEffects,
  extractAndStripEffects,
  generateClipPath,
  getLayoutSize,
  hasEffects,
  mergeEffects,
  observeAnchor,
  observeResize,
  acquirePosition,
  releasePosition,
  restoreStyles,
  type Measured,
  type MeasuredSize,
  type SmoothCornerOptions,
} from '@lisse/core';

/** Figma's default smoothing. */
const SMOOTHING = 0.6;

function attach(node: HTMLElement, corners: SmoothCornerOptions): () => void {
  const extracted = extractAndStripEffects(node);
  let pendingSize: MeasuredSize | undefined = extracted.size;
  const effects = mergeEffects(extracted, undefined);

  let anchor: HTMLElement | null = null;
  let acquired = false;
  let unobserveAnchor: (() => void) | undefined;
  let border: ReturnType<typeof createSvgEffects> | undefined;
  let shadow: ReturnType<typeof createDropShadow> | undefined;
  if (hasEffects(effects) && node.parentElement) {
    // The overlay lives in the parent: clip-path clips the node's own subtree.
    anchor = node.parentElement;
    acquired = acquirePosition(anchor);
    unobserveAnchor = observeAnchor(anchor, node);
    border = createSvgEffects(anchor, node);
    if (effects.shadow) shadow = createDropShadow(anchor, node);
  }

  const savedClip = node.style.clipPath;
  let last = '';
  const apply = (measured?: Measured | MeasuredSize) => {
    const size = measured ?? pendingSize ?? getLayoutSize(node);
    pendingSize = undefined;
    const { width, height } = size;
    if (width <= 0 || height <= 0) return;
    const placed = measured && 'offsetLeft' in measured ? measured : undefined;
    const x = anchor ? (placed?.offsetLeft ?? node.offsetLeft) : 0;
    const y = anchor ? (placed?.offsetTop ?? node.offsetTop) : 0;
    const key = `${width}|${height}|${x}|${y}`;
    if (key === last) return;
    last = key;
    node.style.clipPath = generateClipPath(width, height, corners);
    border?.update(corners, effects, width, height, { x, y });
    shadow?.update(corners, effects.shadow ?? DEFAULT_SHADOW, width, height, { x, y });
  };
  const unobserve = observeResize(node, apply);

  return () => {
    unobserve();
    unobserveAnchor?.();
    node.style.clipPath = savedClip;
    border?.destroy();
    shadow?.destroy();
    restoreStyles(node, extracted.savedStyles);
    if (acquired && anchor) releasePosition(anchor);
  };
}

/**
 * Ref that gives an element squircle corners of `radius` px. Call it in JSX
 * (`ref={smooth(24)}`): the factory runs with the component as owner, so it can
 * schedule the setup and cleanup; the ref callback itself only stores the node.
 */
export function smooth(radius: number, smoothing = SMOOTHING) {
  let el: HTMLElement | undefined;
  onSettled(() => (el ? attach(el, { radius, smoothing }) : undefined));
  return (node: HTMLElement) => {
    el = node;
  };
}
