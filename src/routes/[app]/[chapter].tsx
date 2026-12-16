import { Title } from '@solidjs/meta';
import { useParams } from '@solidjs/router';
import { Show, createMemo } from 'solid-js';
import { findApp } from '../../apps/registry';
import { chapterIds, runTitle } from '../../kit/run';
import { Player } from '../../kit/ui/Player';
import NotFound from '../[...404]';

export default function PlayPage() {
  const params = useParams<{ app: string; chapter: string }>();
  const app = createMemo(() => findApp(params.app));
  const valid = createMemo(() => {
    const a = app();
    return !!a && !!chapterIds(a, params.chapter);
  });
  return (
    <Show when={valid()} fallback={<NotFound />}>
      <Title>{runTitle(app()!, params.chapter)}</Title>
      <Show when={`${params.app}/${params.chapter}`} keyed>
        <Player app={app()!} chapter={params.chapter} />
      </Show>
    </Show>
  );
}
