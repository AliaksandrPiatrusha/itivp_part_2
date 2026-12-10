import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchColors, isCanceled } from '../api';
import { registerColors } from '../data/colors';
import { useSocketEvent } from '../realtime/context';
import { ColorsContext } from './colorsContext';

export default function ColorsProvider({ children }) {
  const [colors, setColors] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const apply = useCallback(list => {
    registerColors(list);
    setColors(list);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchColors(controller.signal)
      .then(apply)
      .catch(error => {
        if (!isCanceled(error)) setColors(prev => prev ?? []);
      });
    return () => controller.abort();
  }, [apply, reloadKey]);

  useSocketEvent('colors:changed', apply);

  const reload = useCallback(() => setReloadKey(k => k + 1), []);
  const value = useMemo(() => ({ colors: colors ?? [], ready: colors !== null, apply, reload }), [colors, apply, reload]);

  return <ColorsContext.Provider value={value}>{children}</ColorsContext.Provider>;
}
