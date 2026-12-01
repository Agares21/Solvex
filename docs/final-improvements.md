# Mejoras finales de evaluación

## Filtros y búsqueda

Los listados visibles permiten buscar por identificador y texto: Productos/Inventario por ID, código o nombre; Proveedores por identificador o nombre; Compras/Pedidos por ID o contraparte; Maquetas por ID, cliente o institución. Productos e Inventario incluyen estado activo/inactivo; Compras, Pedidos y Maquetas incluyen estado.

La exportación admite en SQL Server los parámetros `search` (máximo 150), `status` (máximo 20) e `isActive`. Los filtros de categoría, nivel de stock y pedidos en línea de la interfaz todavía no se aplican a la exportación.

## Reportes CSV

`GET /api/reports/{resource}.csv` acepta `products`, `inventory`, `suppliers`, `purchases`, `orders`, `mockups` o `customers`. El contenido es CSV UTF-8. Los botones envían los filtros de texto, estado y activo compatibles con cada reporte.

Los parámetros inválidos responden ProblemDetails 400 y no exponen traza. Las excepciones de exportación se registran con `ILogger` y traza completa; la interfaz recibe solo el mensaje genérico gestionado por `ApiExceptionHandler`.

## Seguridad y limitaciones

La política global exige autenticación JWT y rol de personal (`Admin` o `Employee`) para los reportes. La interfaz envía el token al descargar. La exportación aún no está restringida exclusivamente al administrador.

## Prueba de humo realizada

Con SQL Express de desarrollo `SolvexHu01Demo`, las solicitudes `products.csv?search=Cuaderno&isActive=true`, `orders.csv?status=Pending` y `mockups.csv?status=Requested` respondieron 200 y CSV válido. Los recursos inexistentes responden 400. No se modificaron registros durante estas comprobaciones.
