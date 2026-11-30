import { useEffect, useState } from 'react';

/** Lagrer en verdi på enheten. Virker også når lagring ikke er tilgjengelig (da huskes den bare til siden lukkes). */
export function usePersisted<T>(key: string, initial: T): [T, (v: T | ((old: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return initial;
      const parsed = JSON.parse(raw);
      return Array.isArray(initial) ? parsed : { ...initial, ...parsed };
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* lagring er ikke tilgjengelig */
    }
  }, [key, value]);
  return [value, setValue];
}
