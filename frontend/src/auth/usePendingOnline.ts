import { useEffect, useRef, useState } from 'react';
import { request } from '../services/http';

const EVERY_MS = 45_000;

/**
 * Cuenta los pedidos de la tienda en línea que siguen pendientes. Consulta al montar, cada 45 s y al volver a la pestaña.
 * `arrived` es la cantidad nueva desde la consulta anterior, para mostrar un aviso.
 */
export function usePendingOnline(enabled: boolean, refreshKey: unknown) {
  const [count, setCount] = useState(0);
  const [arrived, setArrived] = useState(0);
  const last = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const load = () => request<{ count: number }>('/orders/pending-online', { signal: controller.signal })
      .then(({ count: next }) => {
        if (last.current !== null && next > last.current) setArrived(next - last.current);
        last.current = next;
        setCount(next);
      })
      .catch(() => { /* el aviso es secundario: si falla, el panel sigue funcionando */ });
    load();
    const timer = window.setInterval(load, EVERY_MS);
    const onFocus = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onFocus);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', onFocus); };
  }, [enabled, refreshKey]);

  return { count, arrived, dismiss: () => setArrived(0) };
}
