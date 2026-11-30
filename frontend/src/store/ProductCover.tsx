import type { CSSProperties } from 'react';

/** Ilustración de cada categoría: el catálogo no necesita fotos para verse completo. */
export const categoryArt: Record<string, { icon: string; bg: string; accent: string }> = {
  'Cuadernos': { icon: '📓', bg: '#315b91', accent: '#f5c542' },
  'Escritura': { icon: '✏️', bg: '#f5c542', accent: '#243b5a' },
  'Arte y manualidades': { icon: '🎨', bg: '#d94b43', accent: '#fff1c4' },
  'Útiles escolares': { icon: '🎒', bg: '#e99142', accent: '#243b5a' },
  'Libros': { icon: '📚', bg: '#243b5a', accent: '#f5c542' },
  'Oficina': { icon: '📎', bg: '#5f7d95', accent: '#fff1c4' },
  'Maquetas y material': { icon: '🧩', bg: '#3f8f6b', accent: '#fff1c4' },
  'Otros': { icon: '🛍️', bg: '#8a6f5a', accent: '#fff1c4' },
};

export const artFor = (category: string) => categoryArt[category] ?? categoryArt['Otros']!;

export function ProductCover({ name, category, size = 'card' }: { name: string; category: string; size?: 'card' | 'large' | 'thumb' }) {
  const art = artFor(category);
  // Variación estable por nombre para que dos productos de la misma categoría no se vean idénticos.
  const seed = [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7);
  const style = { '--cover-bg': art.bg, '--cover-accent': art.accent, '--cover-tilt': `${(seed % 13) - 6}deg`, '--cover-shift': `${seed % 40}%` } as CSSProperties;
  return <div className={`product-cover product-cover-${size}`} style={style} aria-hidden="true">
    <span className="product-cover-icon">{art.icon}</span>
    {size === 'large' && <span className="product-cover-label">{category}</span>}
  </div>;
}
