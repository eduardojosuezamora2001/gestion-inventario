# Obra · Control de inventario

Prototipo para **Constructora Del Valle S.A.**, basado en la Opción 2 del Quiz #2: controlar existencias por material y por bodega u obra, calcular alertas de reorden, conservar la trazabilidad de movimientos y señalar posibles órdenes de compra duplicadas.

La aplicación usa React + TypeScript + Vite en `front/`, Node.js + Express en `back/` y PostgreSQL local. Las reglas y el flujo programado viven en el backend. No requiere Docker ni n8n.

## Requisitos

- Node.js 22 o superior.
- pnpm.
- PostgreSQL instalado y ejecutándose localmente; no se incluye ni se inicia automáticamente.

## Instalación en Windows

### 1. Crear la base de datos

Desde PowerShell, crea una base vacía con el usuario local de PostgreSQL:

```powershell
createdb -U postgres gestion_inventario
```

Si `createdb` no está en `PATH`, abre SQL Shell (psql) y ejecuta:

```sql
CREATE DATABASE gestion_inventario;
```

### 2. Configurar y preparar el backend

```powershell
Set-Location .\back
pnpm install
Copy-Item .env.example .env
```

Edita `back/.env` y reemplaza la contraseña de ejemplo de `DATABASE_URL` por la contraseña real de tu usuario PostgreSQL. No compartas ni subas ese archivo.

```env
PORT=4000
DATABASE_URL=postgresql://postgres:TU_CLAVE@localhost:5432/gestion_inventario
CORS_ORIGIN=http://localhost:5173
DUPLICATE_WINDOW_DAYS=3
DUPLICATE_QUANTITY_TOLERANCE=0.20
REORDER_CHECK_INTERVAL_MS=300000
```

Crea las tablas, vistas e índices y carga datos demostrativos:

```powershell
pnpm run db:setup
```

El script es repetible: no elimina la base ni sus datos; inserta/actualiza los registros de demostración existentes.

### 3. Iniciar la API

En una terminal, desde `back/`:

```powershell
pnpm run dev
```

La API escucha en `http://localhost:4000`. Comprueba la conexión a PostgreSQL:

```powershell
Invoke-RestMethod http://localhost:4000/api/health
```

La respuesta correcta es `{ status: "ok", database: "connected" }`.

### 4. Iniciar React

En otra terminal, desde la raíz del proyecto:

```powershell
Set-Location .\front
pnpm install
pnpm run dev
```

Abre la dirección que indique Vite (por defecto `http://localhost:5173`). El proxy de desarrollo reenvía `/api` a `http://localhost:4000`.

## Funcionalidad

- Catálogo de materiales con SKU, categoría, unidad y política de stock por ubicación.
- Existencias calculadas a partir del historial de entradas, salidas, traslados y ajustes; no se editan directamente.
- Política por ubicación: stock mínimo/máximo, demanda diaria promedio/máxima y plazo de entrega.
- Alertas persistentes cuando el stock es menor o igual al punto de reorden. El backend las recalcula al iniciar, al consultar el dashboard, después de movimientos y cada cinco minutos.
- Órdenes de compra y lista de pares posiblemente duplicados.
- Filtro de movimientos por material, responsable, fecha, documento de origen y notas.
- Dashboard adaptable con resumen, alertas, compras por revisar y stock por material.

Las alertas se muestran en la aplicación y en la tabla `reorder_alerts`; no se envían correos ni mensajes externos.

## Reglas de negocio

### Stock de seguridad y punto de reorden

Por cada material y ubicación:

```text
stock de seguridad (SS) = max(demanda máxima diaria - demanda promedio diaria, 0) × plazo de entrega
punto de reorden (PR) = demanda promedio diaria × plazo de entrega + SS
```

Una alerta se activa si `stock actual <= PR`. El stock se deriva de la vista `inventory_stock`; `inventory_positions` calcula SS y PR desde la política.

| Material | SS | PR | Stock inicial | Decisión |
|---|---:|---:|---:|---|
| Cemento gris 50 kg | 45 sacos | 165 sacos | 190 sacos | No reponer |
| Varilla #3 grado 40 | 200 unidades | 800 unidades | 850 unidades | No reponer |
| Block 12 × 20 × 40 | 1.200 unidades | 3.600 unidades | 2.800 unidades | Reponer |
| Arena | 8 m³ | 20 m³ | 14 m³ | Reponer |

Arena es la prioridad inmediata por su menor cobertura relativa al plazo de entrega; después, block. En el seed, las existencias se distribuyen por ubicación, por lo que la aplicación calcula el PR y el estado de cada ubicación configurada.

La tabla A5 es el cálculo consolidado solicitado por la guía. La operación por ubicación puede alertar aunque la suma de una empresa supere ese PR global: en el seed, por ejemplo, Bodega Central tiene 350 varillas frente a su PR local de 400, aunque ambas ubicaciones suman 850 frente al PR consolidado de 800.

### Posibles órdenes duplicadas

Dos órdenes se señalan para revisión cuando corresponden al mismo proveedor y material, sus fechas están separadas por hasta `DUPLICATE_WINDOW_DAYS` y la diferencia entre sus cantidades es menor o igual a `DUPLICATE_QUANTITY_TOLERANCE` de la mayor cantidad. Los valores iniciales son 3 días y 20%.

La regla identifica **posibles** duplicados, no confirma que una compra sea indebida. Por ejemplo, OC-1041 y OC-1042 comparten proveedor, material, cantidad y fecha; OC-1050 y OC-1053 tienen el mismo proveedor y material, un día de diferencia y cantidades similares.

## API principal

| Método | Ruta | Uso |
|---|---|---|
| `GET` | `/api/health` | Comprueba la conexión a PostgreSQL |
| `GET` | `/api/dashboard` | Resumen, materiales, ubicaciones, alertas, pares sospechosos y movimientos recientes |
| `GET`, `POST` | `/api/materials` | Consultar y crear materiales con una política inicial |
| `GET` | `/api/locations` | Consultar bodegas y obras |
| `GET`, `POST` | `/api/movements` | Consultar y registrar movimientos |
| `GET` | `/api/materials/:id/traceability` | Historial de un material |
| `GET` | `/api/alerts/reorder` | Recalcular y consultar alertas activas |
| `GET` | `/api/purchase-orders` | Consultar órdenes |
| `POST` | `/api/purchase-orders` | Registrar una orden |
| `GET` | `/api/purchase-orders/possible-duplicates` | Consultar pares posiblemente duplicados |

Las rutas POST validan los datos con Zod. Las salidas y los traslados no se aceptan si el stock de origen es insuficiente; los ajustes tampoco pueden dejar stock negativo. Las restricciones y claves foráneas de PostgreSQL protegen adicionalmente la integridad.

## Modelo de datos

```text
materials 1 ── * stock_policies * ── 1 locations
materials 1 ── * inventory_movements
locations 1 ── * inventory_movements (origen y/o destino)
materials 1 ── * purchase_orders
materials 1 ── * reorder_alerts * ── 1 locations
```

- `inventory_movements` es el registro histórico; las vistas `inventory_stock` e `inventory_positions` derivan existencias y parámetros de reorden.
- `stock_policies` permite definir políticas distintas para un mismo material en cada ubicación.
- `reorder_alerts` conserva el estado activo/resuelto por combinación de material y ubicación.
- Los movimientos guardan tipo, material, origen/destino, cantidad, usuario, referencia documental, nota y fecha.

## Parte A de la guía: análisis resumido

Estos cálculos responden a los ejercicios de la guía; son material de apoyo para el informe académico, no funciones de aprobación o auditoría implementadas en la aplicación.

### A1. Circuito de compra y aprobaciones

| Etapa | Responsable sugerido | Documento / control |
|---|---|---|
| Requisición | Área solicitante | Requisición con categoría, centro de costo, justificación, cantidad y fecha requerida |
| Aprobación | Jefatura/rol según monto | Validar presupuesto, necesidad y nivel de autoridad; el solicitante no se aprueba a sí mismo |
| Cotización y selección | Compras | Cotizaciones según umbral, comparación documentada y declaración de conflicto de interés |
| Orden de compra | Compras | OC aprobada con proveedor, precio, cantidad, condiciones y contrato aplicable |
| Recepción | Bodega/obra | Registro de cantidad recibida, fecha, ubicación, condición y referencia a la OC |
| Factura | Cuentas por pagar | Verificación de factura, impuestos, precio y condiciones |
| Pago | Tesorería | Three-way match entre OC aprobada, recepción y factura; separación entre quien registra y quien paga |

Umbrales sugeridos por la guía: hasta ₡250.000, jefatura solicitante y una cotización; ₡250.001–₡2.000.000, Compras y dos; ₡2.000.001–₡10.000.000, Gerencia Financiera y tres; sobre ₡10.000.000, Gerencia General, tres y comité. Definir explícitamente el tratamiento de los límites, impuestos y compras urgentes. Para evitar fraccionamiento, agregar las requisiciones relacionadas por solicitante, proveedor, categoría y proyecto durante una ventana definida (por ejemplo, 30 días) y aplicar aprobación/cotizaciones al monto agregado; generar una excepción auditable si se intenta eludir un umbral.

### A2. Categorías y ahorro potencial

Taxonomía propuesta: **Materiales de construcción › Cemento y agregados / Acero / Mampostería; Seguridad › Guantes; Plomería › Tubería PVC**. Normalizar “Cemento gris 50 kg”, “Saco cemento uso general” y “CEM-GRIS-50” al SKU `MAT-CEM-GRIS-50`. Tratar “Varilla #3 grado 40” y “Hierro 3/8 × 6 m” como el mismo SKU solo tras confirmar diámetro y longitud en la ficha técnica. Los dos nombres de guantes no prueban que sean el mismo material: separar nitrilo de guante de trabajo hasta validar especificación.

Al precio mínimo observado, el cemento ahorraría ₡30.000 en 200 unidades y ₡32.000 en 40 unidades; la tercera línea ya está al precio mínimo. Para las 60 varillas de la quinta línea, la diferencia sería ₡27.000 frente al menor precio de ₡2.150. **Ahorro potencial total: ₡89.000**, asumiendo equivalencia técnica de la varilla. La categoría estándar permite sumar cantidades comparables y negociar por volumen; sin ella, las compras aparecen como productos distintos y se ocultan el gasto consolidado y el poder de negociación.

### A3. Gasto y fuga de valor

- **Posibles duplicados:** OC-1041/OC-1042 (mismo proveedor, artículo, cantidad y fecha); OC-1050/OC-1053 (mismo proveedor y artículo, un día de diferencia y 500/480 unidades, 4% de diferencia). Confirmar requisiciones, recepciones y facturas antes de considerarlas duplicados reales.
- **Sobreprecio frente al contrato** (cemento ₡6.300 y varilla ₡2.050): OC-1041 ₡30.000; OC-1042 ₡30.000; OC-1047 ₡32.000; OC-1050 ₡50.000; OC-1053 ₡48.000; OC-1058 ₡33.000; OC-1061 ₡0.
- **Exceso observado total:** ₡223.000. Si se repitiera en cada mes, la proyección lineal sería ₡2.676.000 al año; no es una predicción de gasto ni una pérdida confirmada.
- **Controles:** bloquear o escalar compras fuera del precio contratado; comparar órdenes de proveedor/material/cantidad/fecha antes de aprobar; exigir agregación por proyecto y three-way match previo al pago.

### A4. Matriz ponderada de ejemplo

Escala 1–5 (5 es mejor); proveedores ficticios y notas ilustrativas que deben sustituirse por evaluación real.

| Criterio | Peso | Proveedor A | Proveedor B | Proveedor C |
|---|---:|---:|---:|---:|
| Precio | 25% | 4 | 5 | 3 |
| Calidad | 25% | 4 | 3 | 5 |
| Cumplimiento de plazos | 20% | 4 | 3 | 5 |
| Crédito | 10% | 3 | 4 | 4 |
| Servicio posventa | 10% | 4 | 3 | 4 |
| Riesgo / dependencia | 10% | 3 | 4 | 4 |
| **Puntaje ponderado** | **100%** | **3,80 / 5** | **3,70 / 5** | **4,20 / 5** |

Mantener dos fuentes calificadas para materiales críticos: priorizar el proveedor de mayor puntaje, pero conservar una alternativa aprobada para continuidad y capacidad de negociación. Revisar periódicamente pesos y puntuaciones con datos de entregas, reclamos y precios.

### A5. Trazabilidad mínima

Cada movimiento debe guardar material/SKU, tipo, cantidad y unidad, fecha/hora, ubicación de origen y destino, usuario responsable, documento de origen (OC/vale), y nota cuando corresponda. Para una recepción, la OC debe vincularse con la recepción; en salidas y traslados debe identificarse proyecto/obra y responsable receptor. El sistema guarda esos campos en `inventory_movements`.

## Pruebas y estado conocido

En `back/`, ejecuta:

```powershell
pnpm test
```

Las pruebas unitarias cubren cálculo de SS/PR y condiciones límite de la regla de posibles duplicados. En `front/`, ejecuta:

```powershell
pnpm run build
pnpm run lint
```

La compilación de producción y las pruebas de dominio no requieren PostgreSQL. La integración con PostgreSQL sí requiere configurar y arrancar un servicio local; no se ha verificado contra una instancia en este entorno.

## Alcance no implementado

- El prototipo no gestiona requisiciones ni aprobaciones por monto, no bloquea OC fuera de contrato y no ejecuta pagos. La guía los plantea como análisis/propuestas o puntos extra, no como requisitos mínimos de la Opción 2.
- Las alertas son internas (tabla y API); no hay notificación por correo, Telegram o Slack.
- Las identidades de usuario, áreas, proveedores y cifras del seed son datos de demostración. Sustitúyelos y revisa las equivalencias de artículos antes de usarlo con datos reales.
- Las órdenes se registran separadamente de los movimientos de recepción; la referencia documental permite rastrear la entrada, pero no hay flujo de recepción contra una OC.
