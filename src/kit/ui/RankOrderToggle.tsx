import { useContext } from 'solid-js';
import { StudyContext } from '../store';
import { Segmented } from './Segmented';

/** The 순서 setting that rank cards follow. */
export function RankOrderToggle() {
  const study = useContext(StudyContext)!;
  return (
    <Segmented
      label="순서"
      value={study.state.settings.rankOrder}
      options={[
        { value: 'exact', label: '순서대로' },
        { value: 'any', label: '순서 상관없이' },
      ]}
      onChange={(v) => study.setRankOrder(v)}
    />
  );
}
