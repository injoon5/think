import { Title } from '@solidjs/meta';
import { useParams } from '@solidjs/router';
import { Show, createMemo } from 'solid-js';
import { findApp } from '../../apps/registry';
import { ALL } from '../../kit/run';
import { Player } from '../../kit/ui/Player';
import NotFound from '../[...404]';

export default function PlayPage() {
  const params = useParams<{ app: string; chapter: string }>();
  const app = createMemo(() => findApp(params.app));
  const valid = createMemo(() => {
    const a = app();
    return !!a && (params.chapter === ALL || a.chapters.some((c) => c.id === params.chapter));
  });
  const title = () => {
    const a = app();
    const ch = a?.chapters.find((c) => c.id === params.chapter);
    return `${ch?.title ?? '전체'} · ${a?.title ?? ''}`;
  };
  return (
    <Show when={valid()} fallback={<NotFound />}>
      <Title>{title()}</Title>
      <Show when={`${params.app}/${params.chapter}`} keyed>
        <Player app={app()!} chapter={params.chapter} />
      </Show>
    </Show>
  );
}
