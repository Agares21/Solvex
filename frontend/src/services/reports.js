import { getToken } from '../auth/session';

export async function downloadCsv(resource, filters = {}) {
  const base = import.meta.env.VITE_API_BASE_URL;
  if (!base) throw new Error('Configura VITE_API_BASE_URL en frontend/.env.');
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value !== undefined && value !== null).map(([key, value]) => [key, String(value)]));
  let response;
  const token = getToken();
  try { response = await fetch(`${base.replace(/\/$/, '')}/reports/${resource}.csv?${query}`, { headers: { Accept: 'text/csv', ...(token ? { Authorization: `Bearer ${token}` } : {}) } }); }
  catch { throw new Error('No se pudo conectar con el servidor para exportar el reporte.'); }
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new Error(problem?.title || `No se pudo exportar el reporte (${response.status}).`);
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a'); link.href = url; link.download = `solvex-${resource}.csv`; link.click(); URL.revokeObjectURL(url);
}
