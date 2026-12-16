import { beforeEach, describe, expect, it } from 'vitest';
import { createStudy } from './store';

describe('study store', () => {
  beforeEach(() => localStorage.clear());

  it('saves every chapter of a run recorded in one tick', () => {
    const study = createStudy();
    study.record('energy', 'coal', 1);
    study.record('energy', 'oil', 0.5);
    study.setRankOrder('any');
    const reloaded = createStudy();
    expect(reloaded.state.progress.energy).toMatchObject({ coal: { best: 1 }, oil: { best: 0.5 } });
    expect(reloaded.state.settings.rankOrder).toBe('any');
  });

  it('keeps the best score across plays', () => {
    const study = createStudy();
    study.record('energy', 'coal', 0.8);
    study.record('energy', 'coal', 0.4);
    expect(createStudy().state.progress.energy.coal).toMatchObject({ best: 0.8, last: 0.4, plays: 2 });
  });
});
