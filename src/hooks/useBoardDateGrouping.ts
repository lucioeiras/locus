import { useCallback, useEffect, useState } from 'react';

import { loadDateGrouping, saveDateGrouping } from '@/lib/boardViewPreferences';
import { DEFAULT_DATE_GROUPING, type DateGrouping } from '@/lib/library/dateGrouping';

export function useBoardDateGrouping() {
  const [dateGrouping, setState] = useState<DateGrouping>(DEFAULT_DATE_GROUPING);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (touched) return;
    let active = true;
    loadDateGrouping().then((value) => {
      if (active) setState(value);
    });
    return () => {
      active = false;
    };
  }, [touched]);

  const setDateGrouping = useCallback((value: DateGrouping) => {
    setTouched(true);
    setState(value);
    void saveDateGrouping(value);
  }, []);

  return { dateGrouping, setDateGrouping };
}
