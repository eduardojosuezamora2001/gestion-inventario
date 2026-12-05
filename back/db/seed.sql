INSERT INTO locations (name, location_type)
VALUES
  ('Bodega Central', 'warehouse'),
  ('Obra Escazú', 'worksite'),
  ('Obra Alajuela', 'worksite')
ON CONFLICT (name) DO NOTHING;

INSERT INTO materials (sku, name, category, unit)
VALUES
  ('MAT-CEM-GRIS-50', 'Cemento gris 50 kg', 'Materiales de construcción / Cemento y agregados', 'saco'),
  ('MAT-VAR-3-G40', 'Varilla #3 grado 40', 'Materiales de construcción / Acero', 'unidad'),
  ('MAT-BLK-12-20-40', 'Block 12 × 20 × 40', 'Materiales de construcción / Mampostería', 'unidad'),
  ('MAT-ARENA-M3', 'Arena', 'Materiales de construcción / Cemento y agregados', 'm³'),
  ('PRO-GUANTE-NITRILO-L', 'Guantes de nitrilo talla L', 'Seguridad / Guantes', 'par'),
  ('PVC-TUBO-12-SDR135', 'Tubo PVC 1/2 SDR 13.5', 'Plomería / Tubería PVC', 'unidad')
ON CONFLICT (sku) DO UPDATE SET
  name = EXCLUDED.name,
  category = EXCLUDED.category,
  unit = EXCLUDED.unit,
  active = true;

INSERT INTO stock_policies
  (material_id, location_id, stock_min, stock_max, average_daily_demand,
   maximum_daily_demand, lead_time_days)
SELECT m.id, l.id, policy.stock_min, policy.stock_max, policy.average_daily_demand,
       policy.maximum_daily_demand, policy.lead_time_days
FROM (VALUES
  ('MAT-CEM-GRIS-50', 'Bodega Central', 45, 600, 20, 28, 3),
  ('MAT-CEM-GRIS-50', 'Obra Escazú', 0, 300, 20, 27, 3),
  ('MAT-VAR-3-G40', 'Bodega Central', 200, 1500, 60, 80, 5),
  ('MAT-VAR-3-G40', 'Obra Escazú', 0, 1000, 60, 80, 5),
  ('MAT-BLK-12-20-40', 'Bodega Central', 1200, 5000, 600, 900, 4),
  ('MAT-BLK-12-20-40', 'Obra Alajuela', 0, 3000, 0, 0, 4),
  ('MAT-ARENA-M3', 'Bodega Central', 8, 40, 3, 5, 2),
  ('MAT-ARENA-M3', 'Obra Escazú', 0, 30, 3, 5, 2)
) AS policy(sku, location_name, stock_min, stock_max, average_daily_demand,
            maximum_daily_demand, lead_time_days)
JOIN materials m ON m.sku = policy.sku
JOIN locations l ON l.name = policy.location_name
ON CONFLICT (material_id, location_id) DO UPDATE SET
  stock_min = EXCLUDED.stock_min,
  stock_max = EXCLUDED.stock_max,
  average_daily_demand = EXCLUDED.average_daily_demand,
  maximum_daily_demand = EXCLUDED.maximum_daily_demand,
  lead_time_days = EXCLUDED.lead_time_days;

INSERT INTO inventory_movements
  (movement_type, material_id, from_location_id, to_location_id, quantity,
   user_name, document_ref, notes, created_at)
SELECT
  movement.movement_type,
  m.id,
  source.id,
  destination.id,
  movement.quantity,
  'Sistema de demostración',
  movement.document_ref,
  movement.notes,
  movement.created_at::timestamptz
FROM (VALUES
  ('entry', 'MAT-CEM-GRIS-50', NULL, 'Bodega Central', 120, 'OC-1061', 'Entrada de cemento recibida', '2026-10-15 09:00:00-06'),
  ('exit', 'MAT-CEM-GRIS-50', 'Bodega Central', NULL, 30, 'VALE-2081', 'Despacho a obra', '2026-10-16 08:30:00-06'),
  ('entry', 'MAT-CEM-GRIS-50', NULL, 'Obra Escazú', 120, 'OC-1041', 'Recepción en obra', '2026-10-02 11:15:00-06'),
  ('exit', 'MAT-CEM-GRIS-50', 'Obra Escazú', NULL, 20, 'VALE-2040', 'Consumo de obra', '2026-10-03 14:10:00-06'),
  ('entry', 'MAT-VAR-3-G40', NULL, 'Bodega Central', 450, 'OC-1050', 'Recepción de varilla', '2026-10-08 10:00:00-06'),
  ('exit', 'MAT-VAR-3-G40', 'Bodega Central', NULL, 100, 'VALE-2090', 'Despacho a obra', '2026-10-12 08:45:00-06'),
  ('entry', 'MAT-VAR-3-G40', NULL, 'Obra Escazú', 550, 'OC-1053', 'Recepción en obra', '2026-10-09 12:00:00-06'),
  ('exit', 'MAT-VAR-3-G40', 'Obra Escazú', NULL, 50, 'VALE-2097', 'Consumo de obra', '2026-10-14 16:20:00-06'),
  ('entry', 'MAT-BLK-12-20-40', NULL, 'Bodega Central', 2000, 'OC-1101', 'Reposición de block', '2026-10-20 09:30:00-06'),
  ('exit', 'MAT-BLK-12-20-40', 'Bodega Central', NULL, 200, 'VALE-2102', 'Salida a obra', '2026-10-22 07:55:00-06'),
  ('entry', 'MAT-BLK-12-20-40', NULL, 'Obra Alajuela', 1000, 'OC-1102', 'Recepción de block', '2026-10-20 13:15:00-06'),
  ('entry', 'MAT-ARENA-M3', NULL, 'Bodega Central', 10, 'OC-1110', 'Recepción de arena', '2026-10-25 10:00:00-06'),
  ('exit', 'MAT-ARENA-M3', 'Bodega Central', NULL, 2, 'VALE-2110', 'Consumo de arena', '2026-10-26 08:00:00-06'),
  ('entry', 'MAT-ARENA-M3', NULL, 'Obra Escazú', 8, 'OC-1111', 'Recepción de arena', '2026-10-25 12:00:00-06'),
  ('exit', 'MAT-ARENA-M3', 'Obra Escazú', NULL, 2, 'VALE-2112', 'Consumo de obra', '2026-10-27 08:00:00-06')
) AS movement(movement_type, sku, source_name, destination_name, quantity,
              document_ref, notes, created_at)
JOIN materials m ON m.sku = movement.sku
LEFT JOIN locations source ON source.name = movement.source_name
LEFT JOIN locations destination ON destination.name = movement.destination_name
WHERE NOT EXISTS (
  SELECT 1
  FROM inventory_movements existing
  WHERE existing.material_id = m.id
    AND existing.document_ref = movement.document_ref
    AND existing.movement_type = movement.movement_type
);

INSERT INTO purchase_orders
  (order_number, supplier, material_id, quantity, unit_price, ordered_on)
SELECT po.order_number, po.supplier, m.id, po.quantity, po.unit_price, po.ordered_on::date
FROM (VALUES
  ('OC-1041', 'Proveedor A', 'MAT-CEM-GRIS-50', 200, 6450, '2026-10-02'),
  ('OC-1042', 'Proveedor A', 'MAT-CEM-GRIS-50', 200, 6450, '2026-10-02'),
  ('OC-1047', 'Proveedor B', 'MAT-CEM-GRIS-50', 40, 7100, '2026-10-06'),
  ('OC-1050', 'Proveedor C', 'MAT-VAR-3-G40', 500, 2150, '2026-10-08'),
  ('OC-1053', 'Proveedor C', 'MAT-VAR-3-G40', 480, 2150, '2026-10-09'),
  ('OC-1058', 'Proveedor D', 'MAT-VAR-3-G40', 60, 2600, '2026-10-13'),
  ('OC-1061', 'Proveedor A', 'MAT-CEM-GRIS-50', 300, 6300, '2026-10-15')
) AS po(order_number, supplier, sku, quantity, unit_price, ordered_on)
JOIN materials m ON m.sku = po.sku
ON CONFLICT (order_number) DO NOTHING;

INSERT INTO reorder_alerts (material_id, location_id, status)
SELECT material_id, location_id, 'active'
FROM inventory_positions
WHERE reorder_point IS NOT NULL AND current_stock <= reorder_point
ON CONFLICT (material_id, location_id) DO UPDATE SET
  status = 'active',
  resolved_at = NULL,
  updated_at = now();
