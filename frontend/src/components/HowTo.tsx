import type { ReactNode } from 'react';
import './ProductSearch.css';

/** Explicación plegable de cómo se usa una sección del panel. */
export function HowTo({ title = '¿Cómo funciona esta sección?', children }: { title?: string; children: ReactNode }) {
  return <details className="howto">
    <summary><span aria-hidden="true">💡</span> {title}</summary>
    <div className="howto-body">{children}</div>
  </details>;
}
