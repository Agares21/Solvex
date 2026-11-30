/** Mismas categorías que ProductCategories.All en el backend. */
export const PRODUCT_CATEGORIES = ['Cuadernos', 'Escritura', 'Arte y manualidades', 'Útiles escolares', 'Libros', 'Oficina', 'Maquetas y material', 'Otros'] as const;
export interface ProductInput { code: string; name: string; description: string | null; price: number; category?: string }
export interface Product extends ProductInput { id: number; isActive: boolean }
