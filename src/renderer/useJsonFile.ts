/** Loads/saves a JSON document in GRAYGUSE PC with a sanitiser; reports damage instead of crashing. */
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { pcPath, useUi } from './store';

export function useJsonFile<T>(rel: string, sanitise: (v: unknown) => T) {
  const [data, setData] = useState<T>(() => sanitise(null));
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    void (async () => {
      try {
        const raw = await api.fs.readText(pcPath(rel));
        setData(sanitise(raw ? JSON.parse(raw) : null));
      } catch (e) {
        api.log('warn', `${rel} unreadable: ${String(e)}`);
        useUi.getState().toast(`${rel.toUpperCase()} DAMAGED – STARTED EMPTY`, 'warn');
      }
      setLoaded(true);
    })();
  }, [rel]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = useCallback((next: T) => {
    setData(next);
    void api.fs.writeText(pcPath(rel), JSON.stringify(next, null, 1)).catch((e) => useUi.getState().toast(`SAVE FAILED: ${String(e)}`, 'error'));
  }, [rel]);
  return { data, save, loaded };
}

export const uid = () => crypto.randomUUID();
