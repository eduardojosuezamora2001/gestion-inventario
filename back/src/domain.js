const DAY_IN_MS = 24 * 60 * 60 * 1000

export function calculateSafetyStock({
  averageDailyDemand,
  maximumDailyDemand,
  leadTimeDays,
}) {
  return Math.max(0, maximumDailyDemand - averageDailyDemand) * leadTimeDays
}

export function calculateReorderPoint(policy) {
  return (
    policy.averageDailyDemand * policy.leadTimeDays +
    calculateSafetyStock(policy)
  )
}

export function isPossibleDuplicate(first, second, rules = {}) {
  const windowDays = rules.windowDays ?? 3
  const quantityTolerance = rules.quantityTolerance ?? 0.2
  const sameSupplier =
    first.supplier.trim().toLocaleLowerCase() ===
    second.supplier.trim().toLocaleLowerCase()
  const sameMaterial = first.materialId === second.materialId
  const daysApart =
    Math.abs(Date.parse(first.orderedOn) - Date.parse(second.orderedOn)) /
    DAY_IN_MS
  const largestQuantity = Math.max(first.quantity, second.quantity)
  const quantityDifference =
    Math.abs(first.quantity - second.quantity) / largestQuantity

  return {
    matches:
      sameSupplier &&
      sameMaterial &&
      daysApart <= windowDays &&
      quantityDifference <= quantityTolerance,
    daysApart,
    quantityDifference,
  }
}

export function findPossibleDuplicatePairs(orders, rules = {}) {
  const pairs = []

  for (let firstIndex = 0; firstIndex < orders.length; firstIndex += 1) {
    for (
      let secondIndex = firstIndex + 1;
      secondIndex < orders.length;
      secondIndex += 1
    ) {
      const first = orders[firstIndex]
      const second = orders[secondIndex]
      const result = isPossibleDuplicate(first, second, rules)

      if (result.matches) {
        const [earlierOrder, laterOrder] =
          first.orderedOn <= second.orderedOn
            ? [first, second]
            : [second, first]

        pairs.push({
          earlierOrder,
          laterOrder,
          daysApart: result.daysApart,
          quantityDifference: result.quantityDifference,
          rule: {
            windowDays: rules.windowDays ?? 3,
            quantityTolerance: rules.quantityTolerance ?? 0.2,
          },
        })
      }
    }
  }

  return pairs
}
