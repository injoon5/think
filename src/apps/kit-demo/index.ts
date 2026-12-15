/**
 * Reference app showing every card kind. `draft: true` keeps it out of production;
 * it appears on the home screen in `pnpm dev` only. Copy from here when building a new app.
 */
import { card, chapter, defineApp, donut } from '../../kit';

export default defineApp({
  slug: 'kit-demo',
  subject: '툴킷',
  title: '카드 종류 예시',
  description: '모든 카드 종류를 한 번씩 보여주는 개발용 앱',
  accent: 'violet',
  draft: true,
  order: 99,
  preview: donut(undefined, [['A', 50], ['B', 30], ['기타', 20]]),
  chapters: [
    chapter({
      id: 'all-kinds',
      title: '모든 카드',
      shuffle: false,
      cards: [
        card.rank({
          prompt: '석탄 수입량',
          source: '2023년 · EI',
          chart: donut('수입량', [['중국', 28.7], ['인도', 15.1], ['일본', 12.4], ['대한민국', 9.0], ['기타', 34.8]]),
        }),
        card.mcq({
          prompt: '천연가스 수출량 1위 국가는?',
          options: ['미국', '카타르', '러시아', '노르웨이'],
          answer: '미국',
        }),
        card.type({ prompt: '석유 매장량의 약 50%가 분포한 곳은?', hint: '서남아시아', answer: { text: '페르시아만', aliases: ['페르시아 만'] } }),
        card.cloze({
          prompt: '석탄',
          text: '[[산업 혁명]] 시기부터 증기 기관의 연료로 이용되었고, 주로 [[제철]] 공업용과 [[화력]] 발전용으로 쓰인다.',
        }),
        card.flash({ prompt: '천연가스 소비가 빠르게 늘어난 까닭은?', back: '냉동 액화 기술의 발달', detail: '운반과 사용이 편리해짐' }),
      ],
    }),
  ],
});
