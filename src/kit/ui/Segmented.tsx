import { For } from 'solid-js';

/** Two-to-four option toggle with a sliding pill. */
export function Segmented<T extends string>(props: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const index = () => Math.max(0, props.options.findIndex((o) => o.value === props.value));
  return (
    <div role="radiogroup" aria-label={props.label} class="relative grid rounded-full bg-surface-2 p-1" style={{ 'grid-template-columns': `repeat(${props.options.length}, minmax(0, 1fr))` }}>
      <div
        aria-hidden="true"
        class="absolute top-1 bottom-1 left-1 rounded-full border border-line bg-surface"
        style={{
          width: `calc((100% - 8px) / ${props.options.length})`,
          transform: `translateX(${index() * 100}%)`,
          transition: 'transform 260ms var(--ease-out)',
        }}
      />
      <For each={props.options}>
        {(o) => (
          <button
            type="button"
            role="radio"
            aria-checked={props.value === o.value ? "true" : "false"}
            class={[
              'relative z-10 h-9 rounded-full px-3 text-label font-semibold transition-colors duration-200',
              props.value === o.value ? 'text-text' : 'text-muted',
            ]}
            onClick={() => props.onChange(o.value)}
          >
            {o.label}
          </button>
        )}
      </For>
    </div>
  );
}
