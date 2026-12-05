import 'dotenv/config'
import express from 'express'
import { z } from 'zod'
import { pool } from './db.js'
import {
  createMaterial,
  createMovement,
  createPurchaseOrder,
  getDashboard,
  getMaterialTraceability,
  listLocations,
  listMaterials,
  listMovements,
  listPossibleDuplicateOrders,
  listPurchaseOrders,
  listReorderAlerts,
  refreshReorderAlerts,
} from './inventory-service.js'

const app = express()
const port = Number(process.env.PORT ?? 4000)
const origin = process.env.CORS_ORIGIN ?? 'http://localhost:5173'

app.use(express.json({ limit: '100kb' }))
app.use((request, response, next) => {
  response.setHeader('Access-Control-Allow-Origin', origin)
  response.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (request.method === 'OPTIONS') {
    response.sendStatus(204)
    return
  }
  next()
})

const materialSchema = z.object({
  sku: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2).max(100),
  unit: z.string().trim().min(1).max(30),
  locationId: z.number().int().positive(),
  stockMin: z.number().nonnegative(),
  stockMax: z.number().positive(),
  averageDailyDemand: z.number().nonnegative(),
  maximumDailyDemand: z.number().nonnegative(),
  leadTimeDays: z.number().int().nonnegative(),
}).refine((value) => value.stockMax >= value.stockMin, {
  message: 'El stock máximo debe ser mayor o igual al mínimo.',
  path: ['stockMax'],
}).refine((value) => value.maximumDailyDemand >= value.averageDailyDemand, {
  message: 'La demanda máxima debe ser mayor o igual al promedio.',
  path: ['maximumDailyDemand'],
})

const movementSchema = z.object({
  movementType: z.enum(['entry', 'exit', 'transfer', 'adjustment']),
  materialId: z.number().int().positive(),
  fromLocationId: z.number().int().positive().optional(),
  toLocationId: z.number().int().positive().optional(),
  quantity: z.number().refine((value) => value !== 0),
  userName: z.string().trim().min(2).max(100),
  documentRef: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional(),
}).superRefine((value, context) => {
  const needsSource = ['exit', 'transfer'].includes(value.movementType)
  const needsDestination = ['entry', 'transfer', 'adjustment'].includes(
    value.movementType,
  )

  if (needsSource && !value.fromLocationId) {
    context.addIssue({
      code: 'custom',
      path: ['fromLocationId'],
      message: 'Selecciona la ubicación de origen.',
    })
  }
  if (needsDestination && !value.toLocationId) {
    context.addIssue({
      code: 'custom',
      path: ['toLocationId'],
      message: 'Selecciona la ubicación de destino.',
    })
  }
  if (value.movementType !== 'adjustment' && value.quantity < 0) {
    context.addIssue({
      code: 'custom',
      path: ['quantity'],
      message: 'La cantidad debe ser positiva para este movimiento.',
    })
  }
  if (
    value.movementType === 'adjustment' &&
    value.fromLocationId !== undefined
  ) {
    context.addIssue({
      code: 'custom',
      path: ['fromLocationId'],
      message: 'Un ajuste solo requiere la ubicación afectada.',
    })
  }
  if (
    value.movementType === 'transfer' &&
    value.fromLocationId === value.toLocationId
  ) {
    context.addIssue({
      code: 'custom',
      path: ['toLocationId'],
      message: 'El origen y el destino deben ser distintos.',
    })
  }
})

const purchaseOrderSchema = z.object({
  orderNumber: z.string().trim().min(2).max(60),
  supplier: z.string().trim().min(2).max(160),
  materialId: z.number().int().positive(),
  quantity: z.number().positive(),
  unitPrice: z.number().nonnegative(),
  orderedOn: z.string().date(),
})

function handleError(response, error) {
  const statusCode = Number.isInteger(error.statusCode)
    ? error.statusCode
    : error.code === '23505'
      ? 409
      : 500
  if (statusCode === 500) {
    console.error(error)
  }
  response.status(statusCode).json({
    error:
      statusCode === 500
        ? 'Ocurrió un error interno. Revisa el log del servidor.'
        : error.message,
  })
}

function validate(schema, request, response) {
  const result = schema.safeParse(request.body)
  if (!result.success) {
    response.status(400).json({
      error: 'Revisa los datos enviados.',
      details: result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    })
    return null
  }
  return result.data
}

app.get('/api/health', async (_request, response) => {
  try {
    await pool.query('SELECT 1')
    response.json({ status: 'ok', database: 'connected' })
  } catch (error) {
    handleError(response, error)
  }
})

app.get('/api/dashboard', async (_request, response) => {
  try {
    response.json(await getDashboard())
  } catch (error) {
    handleError(response, error)
  }
})

app.get('/api/materials', async (_request, response) => {
  try {
    response.json(await listMaterials())
  } catch (error) {
    handleError(response, error)
  }
})

app.post('/api/materials', async (request, response) => {
  const input = validate(materialSchema, request, response)
  if (!input) return
  try {
    response.status(201).json(await createMaterial(input))
  } catch (error) {
    handleError(response, error)
  }
})

app.get('/api/locations', async (_request, response) => {
  try {
    response.json(await listLocations())
  } catch (error) {
    handleError(response, error)
  }
})

app.get('/api/movements', async (request, response) => {
  const materialId = request.query.materialId
    ? Number(request.query.materialId)
    : undefined
  const limit = request.query.limit ? Number(request.query.limit) : 100
  if (
    (materialId !== undefined &&
      (!Number.isInteger(materialId) || materialId < 1)) ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 500
  ) {
    response.status(400).json({ error: 'Filtro o límite inválido.' })
    return
  }
  try {
    response.json(await listMovements({ materialId, limit }))
  } catch (error) {
    handleError(response, error)
  }
})

app.post('/api/movements', async (request, response) => {
  const input = validate(movementSchema, request, response)
  if (!input) return
  try {
    response.status(201).json(await createMovement(input))
  } catch (error) {
    handleError(response, error)
  }
})

app.get('/api/materials/:id/traceability', async (request, response) => {
  const materialId = Number(request.params.id)
  if (!Number.isInteger(materialId) || materialId < 1) {
    response.status(400).json({ error: 'El identificador de material no es válido.' })
    return
  }
  try {
    response.json(await getMaterialTraceability(materialId))
  } catch (error) {
    handleError(response, error)
  }
})

app.get('/api/alerts/reorder', async (_request, response) => {
  try {
    await refreshReorderAlerts()
    response.json(await listReorderAlerts())
  } catch (error) {
    handleError(response, error)
  }
})

app.get('/api/purchase-orders/possible-duplicates', async (_request, response) => {
  try {
    response.json(await listPossibleDuplicateOrders())
  } catch (error) {
    handleError(response, error)
  }
})

app.get('/api/purchase-orders', async (_request, response) => {
  try {
    response.json(await listPurchaseOrders())
  } catch (error) {
    handleError(response, error)
  }
})

app.post('/api/purchase-orders', async (request, response) => {
  const input = validate(purchaseOrderSchema, request, response)
  if (!input) return
  try {
    response.status(201).json(await createPurchaseOrder(input))
  } catch (error) {
    handleError(response, error)
  }
})

app.use((_request, response) => {
  response.status(404).json({ error: 'Ruta no encontrada.' })
})

const server = app.listen(port, async () => {
  console.log(`API de inventario disponible en http://localhost:${port}`)
  try {
    await refreshReorderAlerts()
  } catch (error) {
    console.error('No se pudo actualizar las alertas de reorden:', error)
  }
})

const checkInterval = Number(process.env.REORDER_CHECK_INTERVAL_MS ?? 300_000)
const reorderTimer = setInterval(async () => {
  try {
    await refreshReorderAlerts()
  } catch (error) {
    console.error('Falló la revisión programada de reorden:', error)
  }
}, checkInterval)

function shutdown() {
  clearInterval(reorderTimer)
  server.close(() => {
    pool.end().then(() => process.exit(0))
  })
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
