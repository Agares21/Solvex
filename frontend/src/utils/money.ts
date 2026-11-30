/** Formato único de importes en toda la app: «Bs 1.234,50» (bolivianos, coma decimal). */
export function formatBs(value: number | string | null | undefined) {
  const amount = Number(value ?? 0);
  return `Bs ${(Number.isFinite(amount) ? amount : 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
