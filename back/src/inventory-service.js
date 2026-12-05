import { pool } from './db.js'
import { calculateReorderPoint } from './domain.js'

const numericFields = [
  'id',
  'material_id',
  'location_id',
  'from_location_id',
  'to_location_id',
  'lead_time_days',
  'quantity',
  'current_stock',
  'stock_min',
  'stock_max',
  'average_daily_demand',
  'maximum_daily_demand',
  'lead_time_days',
  'safety_stock',
  'reorder_point',
  'unit_price',
  'unitPrice',
]

function normalizeNumbers(row) {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      value !== null && numericFields.includes(key) ? Number(value) : value,
    ]),
  )
}

function duplicateRules() {
  return {
    windowDays: Number(process.env.DUPLICATE_WINDOW_DAYS ?? 3),
    quantityTolerance: Number(
      process.env.DUPLICATE_QUANTITY_TOLERANCE ?? 0.2,
    ),
  }
}

export async function listMaterials() {
  const { rows } = await pool.query(`
    SELECT
      m.id,
      m.sku,
      m.name,
      m.category,
      m.unit,
      l.id AS location_id,
      l.name AS location_name,
      COALESCE(s.current_stock, 0) AS current_stock,
      p.stock_min,
      p.stock_max,
      p.average_daily_demand,
      p.maximum_daily_demand,
      p.lead_time_days,
      p.safety_stock,
      p.reorder_point
    FROM materials m
    CROSS JOIN locations l
    LEFT JOIN inventory_stock s
      ON s.material_id = m.id AND s.location_id = l.id
    LEFT JOIN inventory_positions p
      ON p.material_id = m.id AND p.location_id = l.id
    ORDER BY m.name, l.name
  `)

  const materials = new Map()
  for (const rawRow of rows) {
    const row = normalizeNumbers(rawRow)
    if (!materials.has(row.id)) {
      materials.set(row.id, {
        id: row.id,
        sku: row.sku,
        name: row.name,
        category: row.category,
        unit: row.unit,
        currentStock: 0,
        stockMin: null,
        stockMax: null,
        averageDailyDemand: null,
        maximumDailyDemand: null,
        leadTimeDays: null,
        safetyStock: null,
        reorderPoint: null,
        locations: [],
      })
    }

    const material = materials.get(row.id)
    material.currentStock += row.current_stock
    if (row.stock_min !== null) {
      material.stockMin =
        (material.stockMin ?? 0) + row.stock_min
      material.stockMax =
        (material.stockMax ?? 0) + row.stock_max
      material.averageDailyDemand =
        (material.averageDailyDemand ?? 0) + row.average_daily_demand
      material.maximumDailyDemand =
        (material.maximumDailyDemand ?? 0) + row.maximum_daily_demand
      material.leadTimeDays = Math.max(
        material.leadTimeDays ?? 0,
        row.lead_time_days,
      )
      material.safetyStock = (material.safetyStock ?? 0) + row.safety_stock
      material.reorderPoint = (material.reorderPoint ?? 0) + row.reorder_point
    }
    material.locations.push({
      id: row.location_id,
      name: row.location_name,
      currentStock: row.current_stock,
      stockMin: row.stock_min,
      stockMax: row.stock_max,
      averageDailyDemand: row.average_daily_demand,
      maximumDailyDemand: row.maximum_daily_demand,
      leadTimeDays: row.lead_time_days,
      safetyStock: row.safety_stock,
      reorderPoint: row.reorder_point,
    })
  }

  return [...materials.values()]
}

export async function listLocations() {
  const { rows } = await pool.query(
    'SELECT id, name, location_type FROM locations ORDER BY name',
  )
  return rows.map(normalizeNumbers)
}

export async function listMovements({ materialId, limit = 100 } = {}) {
  const values = []
  const conditions = []

  if (materialId) {
    values.push(materialId)
    conditions.push(`im.material_id = $${values.length}`)
  }
  values.push(limit)

  const whereClause = conditions.length
    ? `WHERE ${conditions.join(' AND ')}`
    : ''
  const { rows } = await pool.query(
    `
      SELECT
        im.id,
        im.movement_type,
        im.material_id,
        m.sku,
        m.name AS material_name,
        m.unit,
        im.quantity,
        source.name AS from_location,
        destination.name AS to_location,
        im.user_name,
        im.document_ref,
        im.notes,
        im.created_at
      FROM inventory_movements im
      JOIN materials m ON m.id = im.material_id
      LEFT JOIN locations source ON source.id = im.from_location_id
      LEFT JOIN locations destination ON destination.id = im.to_location_id
      ${whereClause}
      ORDER BY im.created_at DESC, im.id DESC
      LIMIT $${values.length}
    `,
    values,
  )
  return rows.map(normalizeNumbers)
}

export async function listPossibleDuplicateOrders() {
  const { rows } = await pool.query(`
    SELECT
      po.id,
      po.order_number,
      po.supplier,
      po.material_id AS "materialId",
      m.sku,
      m.name AS "materialName",
      m.unit,
      po.quantity,
      po.unit_price AS "unitPrice",
      po.ordered_on::text AS "orderedOn"
    FROM purchase_orders po
    JOIN materials m ON m.id = po.material_id
    ORDER BY po.ordered_on DESC, po.order_number
    LIMIT 500
  `)
  const { findPossibleDuplicatePairs } = await import('./domain.js')

  return findPossibleDuplicatePairs(
    rows.map((row) => ({
      ...row,
      id: Number(row.id),
      materialId: Number(row.materialId),
      quantity: Number(row.quantity),
      unitPrice: Number(row.unitPrice),
    })),
    duplicateRules(),
  )
}

export async function listPurchaseOrders() {
  const { rows } = await pool.query(`
    SELECT
      po.id,
      po.order_number,
      po.supplier,
      m.sku,
      m.name AS material_name,
      m.unit,
      po.quantity,
      po.unit_price,
      po.ordered_on,
      po.created_at
    FROM purchase_orders po
    JOIN materials m ON m.id = po.material_id
    ORDER BY po.ordered_on DESC, po.order_number
  `)
  return rows.map(normalizeNumbers)
}

export async function listReorderAlerts() {
  const { rows } = await pool.query(`
    SELECT
      ra.id,
      ra.status,
      ra.first_detected_at,
      ra.updated_at,
      m.id AS material_id,
      m.sku,
      m.name AS material_name,
      m.unit,
      l.id AS location_id,
      l.name AS location_name,
      p.current_stock,
      p.stock_min,
      p.stock_max,
      p.average_daily_demand,
      p.maximum_daily_demand,
      p.lead_time_days,
      p.safety_stock,
      p.reorder_point
    FROM reorder_alerts ra
    JOIN materials m ON m.id = ra.material_id
    JOIN locations l ON l.id = ra.location_id
    JOIN inventory_positions p
      ON p.material_id = ra.material_id AND p.location_id = ra.location_id
    WHERE ra.status = 'active'
    ORDER BY p.current_stock / NULLIF(p.reorder_point, 0), m.name
  `)
  return rows.map(normalizeNumbers)
}

export async function refreshReorderAlerts() {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(`
      UPDATE reorder_alerts ra
      SET status = 'resolved', resolved_at = now(), updated_at = now()
      FROM inventory_positions p
      WHERE ra.material_id = p.material_id
        AND ra.location_id = p.location_id
        AND ra.status = 'active'
        AND (p.reorder_point IS NULL OR p.current_stock > p.reorder_point)
    `)
    await client.query(`
      INSERT INTO reorder_alerts (material_id, location_id, status)
      SELECT material_id, location_id, 'active'
      FROM inventory_positions
      WHERE reorder_point IS NOT NULL AND current_stock <= reorder_point
      ON CONFLICT (material_id, location_id)
      DO UPDATE SET
        status = 'active',
        resolved_at = NULL,
        updated_at = now()
    `)
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

export async function getDashboard() {
  await refreshReorderAlerts()
  const [materials, locations, alerts, duplicates, movements] =
    await Promise.all([
      listMaterials(),
      listLocations(),
      listReorderAlerts(),
      listPossibleDuplicateOrders(),
      listMovements({ limit: 6 }),
    ])

  return {
    summary: {
      materialsTracked: materials.filter((material) =>
        material.locations.some((location) => location.reorderPoint !== null),
      ).length,
      locations: locations.length,
      reorderAlerts: alerts.length,
      duplicateOrders: duplicates.length,
    },
    materials,
    locations,
    reorderAlerts: alerts,
    possibleDuplicates: duplicates,
    recentMovements: movements,
  }
}

export async function createMaterial(input) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `INSERT INTO materials (sku, name, category, unit)
       VALUES ($1, $2, $3, $4)
       RETURNING id, sku, name, category, unit`,
      [input.sku, input.name, input.category, input.unit],
    )
    const material = normalizeNumbers(rows[0])
    await client.query(
      `INSERT INTO stock_policies
        (material_id, location_id, stock_min, stock_max,
         average_daily_demand, maximum_daily_demand, lead_time_days)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        material.id,
        input.locationId,
        input.stockMin,
        input.stockMax,
        input.averageDailyDemand,
        input.maximumDailyDemand,
        input.leadTimeDays,
      ],
    )
    await client.query('COMMIT')
    return material
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

export async function createMovement(input) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const material = await client.query(
      'SELECT id FROM materials WHERE id = $1 FOR UPDATE',
      [input.materialId],
    )
    if (material.rowCount === 0) {
      const error = new Error('El material indicado no existe.')
      error.statusCode = 404
      throw error
    }

    const affectedLocation =
      input.movementType === 'entry'
        ? input.toLocationId
        : input.movementType === 'adjustment'
          ? input.toLocationId
          : input.fromLocationId

    if (input.movementType !== 'entry') {
      const stockResult = await client.query(
        `SELECT current_stock
         FROM inventory_stock
         WHERE material_id = $1 AND location_id = $2`,
        [input.materialId, affectedLocation],
      )
      const currentStock = Number(stockResult.rows[0]?.current_stock ?? 0)
      const stockAfter = currentStock + input.quantity * -1
      if (input.movementType === 'adjustment') {
        const adjustedStock = currentStock + input.quantity
        if (adjustedStock < 0) {
          const error = new Error('El ajuste dejaría el stock en negativo.')
          error.statusCode = 409
          throw error
        }
      } else if (stockAfter < 0) {
        const error = new Error(
          `Stock insuficiente en la ubicación de origen. Disponible: ${currentStock}.`,
        )
        error.statusCode = 409
        throw error
      }
    }

    const { rows } = await client.query(
      `INSERT INTO inventory_movements
        (movement_type, material_id, from_location_id, to_location_id,
         quantity, user_name, document_ref, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, movement_type, material_id, quantity, created_at`,
      [
        input.movementType,
        input.materialId,
        input.fromLocationId ?? null,
        input.toLocationId ?? null,
        input.quantity,
        input.userName,
        input.documentRef ?? null,
        input.notes ?? null,
      ],
    )
    await client.query('COMMIT')
    await refreshReorderAlerts()
    return normalizeNumbers(rows[0])
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

export async function createPurchaseOrder(input) {
  const { rows } = await pool.query(
    `INSERT INTO purchase_orders
      (order_number, supplier, material_id, quantity, unit_price, ordered_on)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, order_number, supplier, material_id, quantity, unit_price, ordered_on`,
    [
      input.orderNumber,
      input.supplier,
      input.materialId,
      input.quantity,
      input.unitPrice,
      input.orderedOn,
    ],
  )
  return normalizeNumbers(rows[0])
}

export async function getMaterialTraceability(materialId) {
  const { rows } = await pool.query(
    `SELECT
      im.id,
      im.movement_type,
      im.quantity,
      im.user_name,
      im.document_ref,
      im.notes,
      im.created_at,
      source.name AS from_location,
      destination.name AS to_location
     FROM inventory_movements im
     LEFT JOIN locations source ON source.id = im.from_location_id
     LEFT JOIN locations destination ON destination.id = im.to_location_id
     WHERE im.material_id = $1
     ORDER BY im.created_at DESC, im.id DESC`,
    [materialId],
  )
  return rows.map(normalizeNumbers)
}

export function calculateMaterialReorderPoint(policy) {
  return calculateReorderPoint(policy)
}
