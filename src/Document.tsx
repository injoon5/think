import type { ParentProps } from 'solid-js';
import { HydrationScript } from '@solidjs/web';
import { CORE_FONT_URL } from './fonts.gen';

// The document shell (replaces index.html). Rendered once at build time; ships no JS.
export default function Document(props: ParentProps) {
  return (
    <html lang="ko">
      <head>
        <meta charset="utf-8" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content"
        />
        <title>think</title>
        <meta name="description" content="카드로 외우는 미니 앱 모음" />
        <meta name="theme-color" content="#fdfdfd" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#0f0f0f" media="(prefers-color-scheme: dark)" />
        <meta name="color-scheme" content="light dark" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="think" />
        <meta name="format-detection" content="telephone=no" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="icon" href="/favicon.ico" sizes="32x32" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="preload" href={CORE_FONT_URL} as="font" type="font/woff2" crossorigin="anonymous" />
        <HydrationScript />
      </head>
      <body>{props.children}</body>
    </html>
  );
}
