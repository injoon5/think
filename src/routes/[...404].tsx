import { Title } from '@solidjs/meta';

export default function NotFound() {
  return (
    <main class="grid min-h-dvh place-items-center px-6 text-center">
      <Title>없는 페이지 · think</Title>
      <div>
        <p class="text-[56px] leading-none font-bold tracking-[-0.03em] text-faint tnum">404</p>
        <p class="mt-3 text-[16px] text-muted">찾는 페이지가 없어요</p>
        <a href="/" class="press mt-6 inline-flex h-12 items-center rounded-full bg-text px-6 text-[15px] font-semibold text-bg">
          목록으로
        </a>
      </div>
    </main>
  );
}
