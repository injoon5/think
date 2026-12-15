import { Title } from '@solidjs/meta';
import { Errored, Loading, onSettled } from 'solid-js';
import { Router } from './router';
import { StudyContext, createStudy } from './kit/store';
import { AnswerInput, ViewportSync } from './kit/ui/keyboard';
import './styles.css';

const RELOADED_AT = 'think:reloaded-at';

export default function App() {
  const study = createStudy();

  onSettled(() => {
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    // A page left open across a deploy asks for chunks that no longer exist.
    // Reload once to pick up the new build; a second failure shows the error screen.
    const onPreloadError = (event: Event) => {
      const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0);
      if (Date.now() - last < 10_000) return;
      event.preventDefault();
      sessionStorage.setItem(RELOADED_AT, String(Date.now()));
      location.reload();
    };
    window.addEventListener('vite:preloadError', onPreloadError);
    return () => window.removeEventListener('vite:preloadError', onPreloadError);
  });

  return (
    <StudyContext value={study}>
      <Router>
        {(props) => (
          <>
            <Title>think</Title>
            <Errored fallback={(err) => <Crashed error={err()} />}>
              <Loading fallback={<div class="min-h-dvh bg-bg" />}>{props.children}</Loading>
            </Errored>
          </>
        )}
      </Router>
      {/* App-wide answer input: never unmounts, so the phone keyboard survives card changes. */}
      <AnswerInput />
      <ViewportSync />
    </StudyContext>
  );
}

/** Shown when a page throws. Reloading fetches the current build. */
function Crashed(props: { error: unknown }) {
  return (
    <main class="mx-auto flex min-h-dvh max-w-[420px] flex-col items-center justify-center px-6 text-center">
      <h1 class="text-[22px] font-bold">페이지를 열지 못했어요</h1>
      <p class="mt-2 text-body text-muted text-pretty">새로고침하면 최신 버전을 다시 불러와요.</p>
      <p class="mt-3 max-w-full text-caption text-muted [overflow-wrap:anywhere]">{errorText(props.error)}</p>
      <button type="button" class="btn btn-primary mt-6 w-full" data-accent="blue" onClick={() => location.reload()}>
        새로고침
      </button>
    </main>
  );
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
