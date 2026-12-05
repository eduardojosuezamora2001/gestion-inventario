import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateReorderPoint,
  calculateSafetyStock,
  findPossibleDuplicatePairs,
  isPossibleDuplicate,
} from '../src/domain.js'

test('calcula stock de seguridad y punto de reorden del caso del cemento', () => {
  const policy = {
    averageDailyDemand: 40,
    maximumDailyDemand: 55,
    leadTimeDays: 3,
  }

  assert.equal(calculateSafetyStock(policy), 45)
  assert.equal(calculateReorderPoint(policy), 165)
})

test('no permite stock de seguridad negativo si la demanda máxima es menor', () => {
  assert.equal(
    calculateSafetyStock({
      averageDailyDemand: 12,
      maximumDailyDemand: 8,
      leadTimeDays: 4,
    }),
    0,
  )
})

test('marca órdenes del mismo proveedor, material, cercanas y con cantidad similar', () => {
  const first = {
    supplier: 'Proveedor A',
    materialId: 1,
    quantity: 200,
    orderedOn: '2026-10-02',
  }
  const second = {
    supplier: 'proveedor a',
    materialId: 1,
    quantity: 180,
    orderedOn: '2026-10-05',
  }

  assert.equal(isPossibleDuplicate(first, second).matches, true)
})

test('descarta compras con otro proveedor, artículo, fecha o cantidad', () => {
  const first = {
    supplier: 'Proveedor A',
    materialId: 1,
    quantity: 200,
    orderedOn: '2026-10-02',
  }

  for (const second of [
    { ...first, supplier: 'Proveedor B' },
    { ...first, materialId: 2 },
    { ...first, orderedOn: '2026-10-06' },
    { ...first, quantity: 150 },
  ]) {
    assert.equal(isPossibleDuplicate(first, second).matches, false)
  }
})

test('construye pares una sola vez y conserva el orden cronológico', () => {
  const pairs = findPossibleDuplicatePairs([
    {
      id: 2,
      supplier: 'Proveedor A',
      materialId: 1,
      quantity: 200,
      orderedOn: '2026-10-03',
    },
    {
      id: 1,
      supplier: 'Proveedor A',
      materialId: 1,
      quantity: 200,
      orderedOn: '2026-10-02',
    },
  ])

  assert.equal(pairs.length, 1)
  assert.equal(pairs[0].earlierOrder.id, 1)
  assert.equal(pairs[0].laterOrder.id, 2)
})
