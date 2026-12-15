import { type AreaChart, type BarChart, type LineChart, card, chapter, defineApp, mulberry32, shuffle } from '../../kit';
import type { CardDef, Series, SeriesColor } from '../../kit';
import { type Fuel, consumption } from './ei-data';
import { type ShareSet, allShares, coal, gas, oil, renewables } from './shares';

/* ------------------------------------------------------------------------ */
/* 에너지 소비 추이 (EI data, drawn like the textbook figures)               */
/* ------------------------------------------------------------------------ */

const FUEL: Record<Fuel, { label: string; color: SeriesColor }> = {
  oil: { label: '석유', color: 'blue' },
  gas: { label: '천연가스', color: 'amber' },
  coal: { label: '석탄', color: 'slate' },
  nuclear: { label: '원자력', color: 'pink' },
  hydro: { label: '수력', color: 'teal' },
  renewables: { label: '재생 에너지', color: 'coral' },
};

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const round1 = (n: number) => Math.round(n * 10) / 10;

function fuelSeries(fuels: readonly Fuel[], years: readonly number[], value: (f: Fuel, y: number) => number): Series[] {
  return fuels.map((f) => ({ key: f, label: FUEL[f].label, color: FUEL[f].color, values: years.map((y) => value(f, y)) }));
}

const AREA_YEARS = range(2000, 2021);
const LINE_YEARS = range(1998, 2021);
const total = (y: number) => Object.values(consumption[y]).reduce((a, b) => a + b, 0);

export const areaChart: AreaChart = {
  type: 'area',
  x: AREA_YEARS,
  series: fuelSeries(['oil', 'gas', 'coal', 'nuclear', 'hydro', 'renewables'], AREA_YEARS, (f, y) => consumption[y][f]),
  y: { max: 600, step: 100, unit: '(엑사줄)' },
  xTicks: [2000, 2005, 2010, 2015, 2021],
  xUnit: '(년)',
  labels: {
    oil: { at: 2016 },
    gas: { at: 2016 },
    coal: { at: 2016 },
    nuclear: { at: 2003, to: [2003, 690] },
    hydro: { at: 2010, to: [2010.5, 715] },
    renewables: { at: 2018, to: [2017.6, 690] },
  },
};

export const lineChart: LineChart = {
  type: 'line',
  x: LINE_YEARS,
  series: fuelSeries(['oil', 'coal', 'gas', 'hydro', 'renewables', 'nuclear'], LINE_YEARS, (f, y) =>
    round1((consumption[y][f] / total(y)) * 100),
  ),
  y: { max: 40, step: 10, unit: '(%)' },
  xTicks: [2000, 2005, 2010, 2015, 2021],
  xUnit: '(년)',
  labels: {
    oil: { at: 2015, to: [2015, 37.5] },
    coal: { at: 2002, to: [2002.5, 24.6] },
    gas: { at: 2012, to: [2013, 26.2] },
    hydro: { at: 2007, to: [2007, 11.6] },
    renewables: { at: 2018, to: [2016.5, 13.2] },
    nuclear: { at: 2003, to: [2003, 2.4] },
  },
};

const BAR_YEARS = [1970, 1980, 1990, 2000, 2010, 2023];
export const barChart: BarChart = {
  type: 'bar',
  categories: BAR_YEARS,
  series: [
    ...fuelSeries(['oil', 'coal', 'gas'], BAR_YEARS, (f, y) => consumption[y][f]),
    {
      key: 'hydro-renewables',
      label: '수력 및 신재생 에너지',
      color: 'teal',
      values: BAR_YEARS.map((y) => round1(consumption[y].hydro + consumption[y].renewables)),
    },
    ...fuelSeries(['nuclear'], BAR_YEARS, (f, y) => consumption[y][f]),
  ],
  y: { max: 700, step: 100, unit: '(EJ)' },
  xUnit: '(년)',
};

/* ------------------------------------------------------------------------ */
/* Multiple choice, generated from the same share data                       */
/* ------------------------------------------------------------------------ */

const ranked = (s: ShareSet) =>
  [...s.chart.slices].filter((x) => !x.other).sort((a, b) => b.value - a.value).map((x) => x.key);
const title = (s: ShareSet) => `${s.resource} ${s.metric}`;

function topOneCard(s: ShareSet, rand: () => number): CardDef {
  const order = ranked(s);
  const others = allShares.flatMap((o) => (o.id === s.id ? [] : ranked(o)));
  const pool = [...new Set([...order.slice(1, 3), ...shuffle(others, rand)])].filter((c) => c !== order[0]);
  return card.mcq({
    id: `top1-${s.id}`,
    prompt: `${title(s)} 1위 국가는?`,
    source: s.source,
    options: [order[0], ...pool.slice(0, 3)],
    answer: 0,
  });
}

function whichChartCard(s: ShareSet, rand: () => number): CardDef {
  const others = allShares.filter((o) => o.id !== s.id);
  // Renewables: the other three renewables. Fossil fuels: two other metrics of the
  // same resource and the same metric of another resource.
  const picks =
    s.metric === '발전량'
      ? others.filter((o) => o.metric === '발전량')
      : [
          ...shuffle(others.filter((o) => o.resource === s.resource), rand).slice(0, 2),
          ...shuffle(others.filter((o) => o.metric === s.metric && o.metric !== '발전량'), rand).slice(0, 1),
        ];
  const options = [title(s), ...picks.map(title)];
  return card.mcq({
    id: `which-${s.id}`,
    prompt: '어떤 자원의 그래프인가요?',
    hint: '국가별 비율을 보고 고르세요',
    source: s.source,
    chart: { ...s.chart, center: undefined },
    options,
    answer: 0,
  });
}

const rand = mulberry32(20231);

const rankCards = (sets: readonly ShareSet[]) =>
  sets.map((s) => card.rank({ id: s.id, prompt: title(s), source: s.source, chart: s.chart }));

/* ------------------------------------------------------------------------ */

export default defineApp({
  slug: 'energy',
  subject: '통합사회2',
  title: '에너지 자원',
  description: '에너지 소비 추이 그래프와 자원별 상위 국가',
  accent: 'blue',
  order: 1,
  preview: coal[0].chart,
  chapters: [
    chapter({
      id: 'trend',
      title: '에너지 소비 추이',
      description: '그래프 빈칸에 에너지원 입력하기',
      cards: [
        card.chart({
          id: 'trend-area',
          prompt: '세계 1차 에너지 소비량',
          hint: '빈칸의 에너지원을 채우세요',
          source: 'EI, 2000-2021년',
          chart: areaChart,
        }),
        card.chart({
          id: 'trend-line',
          prompt: '세계 1차 에너지 소비 구조',
          hint: '빈칸의 에너지원을 채우세요',
          source: 'EI, 1998-2021년',
          chart: lineChart,
        }),
        card.chart({
          id: 'trend-bar',
          prompt: '세계 1차 에너지 소비량 변화',
          hint: '범례의 에너지원을 채우세요',
          source: 'EI, 1970-2023년',
          chart: barChart,
        }),
      ],
    }),
    chapter({ id: 'coal', title: '석탄', description: '생산, 수출, 수입, 소비 상위 국가', cards: rankCards(coal) }),
    chapter({ id: 'oil', title: '석유', description: '생산, 수출, 수입, 소비 상위 국가', cards: rankCards(oil) }),
    chapter({ id: 'gas', title: '천연가스', description: '생산, 수출, 수입, 소비 상위 국가', cards: rankCards(gas) }),
    chapter({
      id: 'renewables',
      title: '신재생 에너지',
      description: '수력, 풍력, 태양광, 지열 발전 상위 국가',
      cards: rankCards(renewables),
    }),
    chapter({
      id: 'top1',
      title: '1위 국가 고르기',
      description: '자원별 1위 국가를 보기에서 고르기',
      cards: allShares.map((s) => topOneCard(s, rand)),
    }),
    chapter({
      id: 'which',
      title: '그래프로 자원 고르기',
      description: '국가별 비율을 보고 어떤 자원인지 고르기',
      cards: allShares.map((s) => whichChartCard(s, rand)),
    }),
  ],
});
