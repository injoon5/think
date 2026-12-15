import { Title } from '@solidjs/meta';
import { Loading, onSettled } from 'solid-js';
import { Router } from './router';
import { StudyContext, createStudy } from './kit/store';
import { AnswerInput, ViewportSync } from './kit/ui/keyboard';
import './styles.css';

export default function App() {
  const study = createStudy();

  onSettled(() => {
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  });

  return (
    <StudyContext value={study}>
      <Router>
        {(props) => (
          <>
            <Title>think</Title>
            <Loading fallback={<div class="min-h-dvh bg-bg" />}>{props.children}</Loading>
          </>
        )}
      </Router>
      {/* App-wide answer input: never unmounts, so the phone keyboard survives card changes. */}
      <AnswerInput />
      <ViewportSync />
    </StudyContext>
  );
}
