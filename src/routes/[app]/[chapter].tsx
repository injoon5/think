import { Title } from '@solidjs/meta';
import { useParams } from '@solidjs/router';
import { Show, createMemo } from 'solid-js';
import { findApp } from '../../apps/registry';
import { ALL, chapterIds } from '../../kit/run';
import { Player } from '../../kit/ui/Player';
import NotFound from '../[...404]';

export default function PlayPage() {
  const params = useParams<{ app: string; chapter: string }>();
  const app = createMemo(() => findApp(params.app));
  const valid = createMemo(() => {
    const a = app();
    return !!a && !!chapterIds(a, params.chapter);
  });
  const title = () => {
    const a = app();
    const ids = (a && chapterIds(a, params.chapter)) ?? [];
    const name =
      params.chapter === ALL ? '전체' : ids.length > 1 ? `챕터 ${ids.length}개` : (a?.chapters.find((c) => c.id === ids[0])?.title ?? '');
    return `${name} - ${a?.title ?? ''}`;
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
