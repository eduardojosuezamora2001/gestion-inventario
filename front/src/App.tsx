import { useCallback, useEffect, useMemo, useState } from 'react'
import './App.css'

type Screen = 'overview' | 'materials' | 'movements' | 'orders' | 'alerts'
type MovementType = 'entry' | 'exit' | 'transfer' | 'adjustment'

type Location = {
  id: number
  name: string
  location_type: 'warehouse' | 'worksite'
}

type LocationStock = {
  id: number
  name: string
  currentStock: number
  stockMin: number | null
  stockMax: number | null
  averageDailyDemand: number | null
  maximumDailyDemand: number | null
  leadTimeDays: number | null
  safetyStock: number | null
  reorderPoint: number | null
}

type Material = {
  id: number
  sku: string
  name: string
  category: string
  unit: string
  currentStock: number
  stockMin: number | null
  stockMax: number | null
  averageDailyDemand: number | null
  maximumDailyDemand: number | null
  leadTimeDays: number | null
  safetyStock: number | null
  reorderPoint: number | null
  locations: LocationStock[]
}

type ReorderAlert = {
  id: number
  status: string
  material_id: number
  sku: string
  material_name: string
  unit: string
  location_id: number
  location_name: string
  current_stock: number
  stock_min: number
  reorder_point: number
  safety_stock: number
  lead_time_days: number
}

type PurchaseOrder = {
  id: number
  order_number: string
  supplier: string
  sku: string
  material_name: string
  unit: string
  quantity: number
  unit_price: number
  ordered_on: string
}

type DuplicateOrder = {
  earlierOrder: PurchaseOrder
  laterOrder: PurchaseOrder
  daysApart: number
  quantityDifference: number
  rule: { windowDays: number; quantityTolerance: number }
}

type Movement = {
  id: number
  movement_type: MovementType
  material_id: number
  sku: string
  material_name: string
  unit: string
  quantity: number
  from_location: string | null
  to_location: string | null
  user_name: string
  document_ref: string | null
  notes: string | null
  created_at: string
}

type Dashboard = {
  summary: {
    materialsTracked: number
    locations: number
    reorderAlerts: number
    duplicateOrders: number
  }
  materials: Material[]
  locations: Location[]
  reorderAlerts: ReorderAlert[]
  possibleDuplicates: DuplicateOrder[]
  recentMovements: Movement[]
}

const movementLabels: Record<MovementType, string> = {
  entry: 'Entrada',
  exit: 'Salida',
  transfer: 'Traslado',
  adjustment: 'Ajuste',
}

const screenTitles: Record<Screen, string> = {
  overview: 'Inventario de obra',
  materials: 'Materiales',
  movements: 'Movimientos',
  orders: 'Órdenes de compra',
  alerts: 'Alertas de reorden',
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  })
  const result = await response.json().catch(() => null)

  if (!response.ok) {
    throw new Error(result?.error ?? `Error HTTP ${response.status}`)
  }
  return result as T
}

function formatNumber(value: number | null | undefined, decimals = 0) {
  if (value === null || value === undefined) return '—'
  return new Intl.NumberFormat('es-CR', {
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
  }).format(value)
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-CR', {
    style: 'currency',
    currency: 'CRC',
    maximumFractionDigits: 0,
  }).format(value)
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('es-CR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value))
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat('es-CR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function LogoMark() {
  return (
    <svg aria-hidden="true" className="brand-mark" viewBox="0 0 34 34">
      <path d="M5 10.5 17 4l12 6.5-12 6.3L5 10.5Z" />
      <path d="M5 16.8 17 23l12-6.2M5 23 17 29l12-6" />
      <path d="M17 16.8V23" />
    </svg>
  )
}

function Icon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    overview: 'M4 5h10v9H4zM18 5h2v5h-2zM18 14h2v5h-2zM4 18h10v2H4z',
    materials: 'M4 6h16M4 12h16M4 18h16M7 4v4M17 10v4M10 16v4',
    movements: 'M4 7h15l-3-3M20 17H5l3 3',
    orders: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7',
    alerts: 'M12 4 3.5 19h17L12 4Zm0 5v4m0 3h.01',
    plus: 'M12 5v14M5 12h14',
    refresh: 'M20 7v5h-5M4 17v-5h5M5.2 9a7 7 0 0 1 11.6-2L20 12M4 12l3.2 5a7 7 0 0 0 11.6-2',
    menu: 'M4 7h16M4 12h16M4 17h16',
    close: 'M6 6l12 12M18 6 6 18',
    arrow: 'M5 12h14m-6-6 6 6-6 6',
    box: 'M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9ZM4 7.5 12 12l8-4.5M12 12v9',
  }

  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[name] ?? paths.box} />
    </svg>
  )
}

function SectionTitle({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <div className="section-title">
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {action}
    </div>
  )
}

function StockLevel({ stock, reorderPoint, unit }: {
  stock: number
  reorderPoint: number | null
  unit: string
}) {
  if (reorderPoint === null) {
    return <span className="muted-copy">Sin parámetros de reorden</span>
  }
  const atRisk = stock <= reorderPoint
  const fill = reorderPoint === 0
    ? 100
    : Math.min(100, Math.max(4, (stock / (reorderPoint * 1.6)) * 100))

  return (
    <div className={`stock-level${atRisk ? ' is-low' : ''}`}>
      <div className="stock-level-copy">
        <strong className="num">{formatNumber(stock)} {unit}</strong>
        <span>PR {formatNumber(reorderPoint)} {unit}</span>
      </div>
      <div
        className="stock-track"
        role="meter"
        aria-label={`Stock ${formatNumber(stock)} ${unit}, punto de reorden ${formatNumber(reorderPoint)} ${unit}`}
        aria-valuemin={0}
        aria-valuemax={Math.max(stock, reorderPoint, 1)}
        aria-valuenow={stock}
      >
        <span style={{ width: `${fill}%` }} />
      </div>
    </div>
  )
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return <div className="empty-state">{children}</div>
}

function App() {
  const [screen, setScreen] = useState<Screen>('overview')
  const [dashboard, setDashboard] = useState<Dashboard | null>(null)
  const [movements, setMovements] = useState<Movement[]>([])
  const [orders, setOrders] = useState<PurchaseOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [movementType, setMovementType] = useState<MovementType>('entry')
  const [materialFilter, setMaterialFilter] = useState('')
  const [movementFormOpen, setMovementFormOpen] = useState(false)
  const [materialFormOpen, setMaterialFormOpen] = useState(false)
  const [orderFormOpen, setOrderFormOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const fetchData = useCallback(() => Promise.all([
    request<Dashboard>('/api/dashboard'),
    request<Movement[]>('/api/movements?limit=100'),
    request<PurchaseOrder[]>('/api/purchase-orders'),
  ]), [])

  const loadData = useCallback(async () => {
    try {
      const [overview, history, purchaseOrders] = await fetchData()
      setDashboard(overview)
      setMovements(history)
      setOrders(purchaseOrders)
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'No se pudieron cargar los datos.',
      )
    } finally {
      setLoading(false)
    }
  }, [fetchData])

  const refreshData = useCallback(async () => {
    setLoading(true)
    setError('')
    await loadData()
  }, [loadData])

  useEffect(() => {
    let cancelled = false
    fetchData()
      .then(([overview, history, purchaseOrders]) => {
        if (cancelled) return
        setDashboard(overview)
        setMovements(history)
        setOrders(purchaseOrders)
      })
      .catch((loadError: unknown) => {
        if (cancelled) return
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'No se pudieron cargar los datos.',
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [fetchData])

  const sortedMaterials = useMemo(
    () =>
      [...(dashboard?.materials ?? [])].sort((first, second) => {
        const firstRisk =
          first.reorderPoint === null ? 2 : first.currentStock <= first.reorderPoint ? 0 : 1
        const secondRisk =
          second.reorderPoint === null ? 2 : second.currentStock <= second.reorderPoint ? 0 : 1
        return firstRisk - secondRisk || first.name.localeCompare(second.name, 'es')
      }),
    [dashboard?.materials],
  )

  const visibleMovements = useMemo(
    () =>
      materialFilter
        ? movements.filter((movement) => String(movement.material_id) === materialFilter)
        : movements,
    [materialFilter, movements],
  )

  function navigate(nextScreen: Screen) {
    setScreen(nextScreen)
    setMenuOpen(false)
    setMovementFormOpen(false)
    setNotice('')
  }

  function openPrimaryAction() {
    if (screen === 'materials') {
      setMaterialFormOpen(true)
      return
    }
    if (screen === 'orders') {
      setOrderFormOpen(true)
      return
    }
    if (screen === 'movements') {
      setMovementFormOpen(true)
      return
    }
    navigate('movements')
    setMovementFormOpen(true)
  }

  const primaryActionLabel = screen === 'materials'
    ? 'Nuevo material'
    : screen === 'orders'
      ? 'Registrar orden'
      : screen === 'movements'
        ? 'Nuevo movimiento'
        : 'Registrar movimiento'

  async function submitForm(
    event: React.FormEvent<HTMLFormElement>,
    endpoint: string,
    successMessage: string,
  ) {
    event.preventDefault()
    setSaving(true)
    setError('')
    const data = Object.fromEntries(new FormData(event.currentTarget).entries())
    const form = event.currentTarget

    try {
      const body = Object.fromEntries(
        Object.entries(data).map(([key, value]) => {
          if (
            [
              'materialId',
              'fromLocationId',
              'toLocationId',
              'locationId',
              'stockMin',
              'stockMax',
              'averageDailyDemand',
              'maximumDailyDemand',
              'leadTimeDays',
              'quantity',
              'unitPrice',
            ].includes(key) &&
            value !== ''
          ) {
            return [key, Number(value)]
          }
          return [key, value]
        }),
      )
      if (endpoint === '/api/movements') {
        body.movementType = movementType
        if (movementType === 'entry' || movementType === 'adjustment') {
          delete body.fromLocationId
        }
        if (movementType === 'exit') delete body.toLocationId
      }

      await request(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      })
      form.reset()
      setMovementFormOpen(false)
      setMaterialFormOpen(false)
      setOrderFormOpen(false)
      setNotice(successMessage)
      await refreshData()
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'No se pudo guardar el registro.',
      )
    } finally {
      setSaving(false)
    }
  }

  const navItems: { id: Screen; label: string; icon: string }[] = [
    { id: 'overview', label: 'Resumen', icon: 'overview' },
    { id: 'materials', label: 'Materiales', icon: 'materials' },
    { id: 'movements', label: 'Movimientos', icon: 'movements' },
    { id: 'orders', label: 'Órdenes de compra', icon: 'orders' },
    { id: 'alerts', label: 'Alertas de reorden', icon: 'alerts' },
  ]

  const alertCount = dashboard?.summary.reorderAlerts ?? 0
  const duplicateCount = dashboard?.summary.duplicateOrders ?? 0

  return (
    <div className="app-shell">
      <header className="mobile-header">
        <button
          className="icon-button mobile-menu-button"
          type="button"
          aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Icon name={menuOpen ? 'close' : 'menu'} />
        </button>
        <span>{screenTitles[screen]}</span>
        <button
          className="mobile-primary"
          type="button"
          onClick={openPrimaryAction}
          aria-label={primaryActionLabel}
        >
          <Icon name="plus" />
        </button>
      </header>

      {menuOpen && (
        <button
          className="mobile-scrim"
          type="button"
          aria-label="Cerrar menú"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <aside className={`sidebar${menuOpen ? ' is-open' : ''}`}>
        <div className="brand-lockup">
          <LogoMark />
          <div>
            <strong>Obra</strong>
            <span>control de inventario</span>
          </div>
        </div>

        <div className="workspace-switcher">
          <span>Empresa</span>
          <strong>Constructora Del Valle</strong>
          <span className="scope-line">{dashboard?.summary.locations ?? '—'} ubicaciones</span>
        </div>

        <div className="nav-group-label">Operación</div>
        <nav className="primary-nav" aria-label="Navegación principal">
          {navItems.slice(0, 3).map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item${screen === item.id ? ' is-active' : ''}`}
              aria-current={screen === item.id ? 'page' : undefined}
              onClick={() => navigate(item.id)}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
              {item.id === 'orders' && duplicateCount > 0 && (
                <span className="nav-count attention-count">{duplicateCount}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="nav-group-label second-nav-label">Seguimiento</div>
        <nav className="primary-nav" aria-label="Seguimiento">
          {navItems.slice(3).map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item${screen === item.id ? ' is-active' : ''}`}
              aria-current={screen === item.id ? 'page' : undefined}
              onClick={() => navigate(item.id)}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
              {item.id === 'alerts' && alertCount > 0 && (
                <span className="nav-count attention-count">{alertCount}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <span className="account-avatar" aria-hidden="true">CD</span>
          <div>
            <strong>Equipo de compras</strong>
            <span>Constructora Del Valle</span>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <div className="page-topline">
          <span>Constructora Del Valle <span aria-hidden="true">/</span> {screenTitles[screen]}</span>
          <button
            type="button"
            className="quiet-button"
            onClick={() => void refreshData()}
            disabled={loading}
          >
            <Icon name="refresh" />
            Actualizar
          </button>
        </div>

        {error && (
          <div className="feedback-message is-error" role="alert">
            <span>{error}</span>
            <button type="button" className="text-button" onClick={() => void refreshData()}>
              Reintentar
            </button>
          </div>
        )}
        {notice && !error && (
          <div className="feedback-message is-success" role="status">{notice}</div>
        )}

        {loading && !dashboard ? (
          <div className="loading-state" aria-live="polite">
            <span className="loading-line title-loading" />
            <span className="loading-line" />
            <span className="loading-line wide-loading" />
          </div>
        ) : dashboard ? (
          <>
            {screen === 'overview' && (
              <Overview
                dashboard={dashboard}
                onNavigate={navigate}
                onNewMovement={() => {
                  navigate('movements')
                  setMovementFormOpen(true)
                }}
              />
            )}
            {screen === 'materials' && (
              <MaterialsScreen
                materials={sortedMaterials}
                locations={dashboard.locations}
                open={materialFormOpen}
                onToggle={() => setMaterialFormOpen((value) => !value)}
                onSubmit={(event) =>
                  void submitForm(
                    event,
                    '/api/materials',
                    'El material quedó registrado con su política de stock.',
                  )
                }
                saving={saving}
                onTrace={(materialId) => {
                  setMaterialFilter(String(materialId))
                  navigate('movements')
                }}
              />
            )}
            {screen === 'movements' && (
              <MovementsScreen
                movements={visibleMovements}
                materials={dashboard.materials}
                locations={dashboard.locations}
                filter={materialFilter}
                setFilter={setMaterialFilter}
                open={movementFormOpen}
                setOpen={setMovementFormOpen}
                type={movementType}
                setType={setMovementType}
                onSubmit={(event) =>
                  void submitForm(
                    event,
                    '/api/movements',
                    'Movimiento registrado. El stock y las alertas ya fueron recalculados.',
                  )
                }
                saving={saving}
              />
            )}
            {screen === 'orders' && (
              <OrdersScreen
                orders={orders}
                duplicates={dashboard.possibleDuplicates}
                materials={dashboard.materials}
                open={orderFormOpen}
                onToggle={() => setOrderFormOpen((value) => !value)}
                onSubmit={(event) =>
                  void submitForm(
                    event,
                    '/api/purchase-orders',
                    'Orden registrada. La regla de posibles duplicados se ejecutó.',
                  )
                }
                saving={saving}
              />
            )}
            {screen === 'alerts' && (
              <AlertsScreen
                alerts={dashboard.reorderAlerts}
                onNewMovement={() => {
                  navigate('movements')
                  setMovementFormOpen(true)
                }}
              />
            )}
          </>
        ) : null}
      </main>
    </div>
  )
}

function Overview({
  dashboard,
  onNavigate,
  onNewMovement,
}: {
  dashboard: Dashboard
  onNavigate: (screen: Screen) => void
  onNewMovement: () => void
}) {
  const metrics = [
    ['Materiales con política', dashboard.summary.materialsTracked],
    ['Ubicaciones', dashboard.summary.locations],
    ['Reorden requerido', dashboard.summary.reorderAlerts],
    ['OC por revisar', dashboard.summary.duplicateOrders],
  ]

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Inventario de obra</h1>
          <p>Stock actual, reposición y compras que requieren una segunda revisión.</p>
        </div>
        <button className="primary-button" type="button" onClick={onNewMovement}>
          <Icon name="plus" />
          Registrar movimiento
        </button>
      </div>

      <section className="metric-strip" aria-label="Resumen del inventario">
        {metrics.map(([label, value]) => (
          <div className="metric" key={label}>
            <span>{label}</span>
            <strong className="num">{formatNumber(Number(value))}</strong>
          </div>
        ))}
      </section>

      <div className="overview-grid">
        <section className="panel reorder-panel">
          <SectionTitle
            title="Reponer ahora"
            description="Ubicaciones cuyo stock llegó al punto de reorden."
            action={
              <button className="text-button" type="button" onClick={() => onNavigate('alerts')}>
                Ver alertas <Icon name="arrow" />
              </button>
            }
          />
          {dashboard.reorderAlerts.length ? (
            <div className="alert-list">
              {dashboard.reorderAlerts.slice(0, 5).map((alert) => (
                <div className="alert-row" key={alert.id}>
                  <div className="alert-item-name">
                    <strong>{alert.material_name}</strong>
                    <span>{alert.location_name} · {alert.sku}</span>
                  </div>
                  <div className="alert-quantity">
                    <strong className="num">{formatNumber(alert.current_stock)} {alert.unit}</strong>
                    <span>PR {formatNumber(alert.reorder_point)} {alert.unit}</span>
                  </div>
                  <span className="status-pill status-warning">Reordenar</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState>No hay materiales bajo su punto de reorden.</EmptyState>
          )}
        </section>

        <section className="panel duplicate-panel">
          <SectionTitle
            title="Órdenes similares"
            description="Mismo proveedor y artículo, fecha cercana y cantidad comparable."
            action={
              <button className="text-button" type="button" onClick={() => onNavigate('orders')}>
                Revisar órdenes <Icon name="arrow" />
              </button>
            }
          />
          {dashboard.possibleDuplicates.length ? (
            <div className="duplicate-list">
              {dashboard.possibleDuplicates.slice(0, 3).map((pair) => (
                <div className="duplicate-row" key={`${pair.earlierOrder.id}-${pair.laterOrder.id}`}>
                  <div className="duplicate-orders">
                    <strong>{pair.earlierOrder.order_number} <span>↔</span> {pair.laterOrder.order_number}</strong>
                    <span>{pair.earlierOrder.material_name} · {pair.earlierOrder.supplier}</span>
                  </div>
                  <div className="duplicate-meta">
                    <strong>{pair.daysApart === 0 ? 'Mismo día' : `${formatNumber(pair.daysApart)} días`}</strong>
                    <span>
                      {formatNumber(pair.earlierOrder.quantity)} / {formatNumber(pair.laterOrder.quantity)} {pair.earlierOrder.unit}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState>No hay órdenes que coincidan con la regla actual.</EmptyState>
          )}
        </section>
      </div>

      <section className="panel stock-panel">
        <SectionTitle
          title="Stock por material"
          description="Existencias agregadas por bodega y obra frente al punto de reorden."
          action={
            <button className="text-button" type="button" onClick={() => onNavigate('materials')}>
              Ver materiales <Icon name="arrow" />
            </button>
          }
        />
        <MaterialTable materials={dashboard.materials.slice(0, 6)} />
      </section>
    </>
  )
}

function MaterialTable({
  materials,
  onTrace,
}: {
  materials: Material[]
  onTrace?: (id: number) => void
}) {
  if (!materials.length) return <EmptyState>No hay materiales registrados.</EmptyState>

  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th>Material</th>
            <th>Ubicaciones</th>
            <th className="numeric">Stock actual</th>
            <th className="stock-column">Nivel de reposición</th>
            <th>Estado</th>
            {onTrace && <th aria-label="Acciones" />}
          </tr>
        </thead>
        <tbody>
          {materials.map((material) => {
            const low =
              material.reorderPoint !== null &&
              material.currentStock <= material.reorderPoint
            return (
              <tr key={material.id}>
                <td>
                  <strong className="primary-cell">{material.name}</strong>
                  <span className="cell-subline">{material.sku} · {material.category.split(' / ').at(-1)}</span>
                </td>
                <td>
                  <span>{material.locations.filter((location) => location.currentStock > 0).length} con existencias</span>
                  <span className="cell-subline">
                    {material.locations.map((location) => location.name).join(' · ')}
                  </span>
                </td>
                <td className="numeric">
                  <strong className="num primary-cell">
                    {formatNumber(material.currentStock)} {material.unit}
                  </strong>
                  {material.stockMin !== null && (
                    <span className="cell-subline">mín. {formatNumber(material.stockMin)} {material.unit}</span>
                  )}
                </td>
                <td>
                  <StockLevel
                    stock={material.currentStock}
                    reorderPoint={material.reorderPoint}
                    unit={material.unit}
                  />
                </td>
                <td>
                  {material.reorderPoint === null ? (
                    <span className="status-pill status-neutral">Configurar</span>
                  ) : low ? (
                    <span className="status-pill status-warning">Reordenar</span>
                  ) : (
                    <span className="status-pill status-good">En rango</span>
                  )}
                </td>
                {onTrace && (
                  <td className="table-action">
                    <button className="text-button" type="button" onClick={() => onTrace(material.id)}>
                      Trazabilidad
                    </button>
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function MaterialsScreen({
  materials,
  locations,
  open,
  onToggle,
  onSubmit,
  saving,
  onTrace,
}: {
  materials: Material[]
  locations: Location[]
  open: boolean
  onToggle: () => void
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
  saving: boolean
  onTrace: (id: number) => void
}) {
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Materiales</h1>
          <p>Catálogo normalizado y políticas de stock por ubicación.</p>
        </div>
        <button className="primary-button" type="button" onClick={onToggle}>
          <Icon name="plus" /> Nuevo material
        </button>
      </div>
      {open && (
        <MaterialForm locations={locations} onSubmit={onSubmit} saving={saving} />
      )}
      <section className="panel">
        <SectionTitle
          title="Catálogo de materiales"
          description={`${materials.length} materiales · nivel de stock calculado desde movimientos.`}
        />
        <MaterialTable materials={materials} onTrace={onTrace} />
      </section>
    </>
  )
}

function MaterialForm({
  locations,
  onSubmit,
  saving,
}: {
  locations: Location[]
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
  saving: boolean
}) {
  return (
    <form className="panel data-form" onSubmit={onSubmit}>
      <SectionTitle
        title="Registrar material"
        description="Define el código interno y la primera política de reposición."
      />
      <div className="form-grid">
        <label>Código interno<input name="sku" required minLength={2} placeholder="MAT-CEM-GRIS-50" /></label>
        <label>Nombre del material<input name="name" required placeholder="Cemento gris 50 kg" /></label>
        <label>Categoría<input name="category" required placeholder="Materiales / Cemento" /></label>
        <label>Unidad<input name="unit" required placeholder="saco" /></label>
        <label>Ubicación<select name="locationId" required defaultValue=""><option value="" disabled>Seleccionar</option>{locations.map((location) => <option value={location.id} key={location.id}>{location.name}</option>)}</select></label>
        <label>Stock mínimo<input name="stockMin" type="number" min="0" step="0.01" required /></label>
        <label>Stock máximo<input name="stockMax" type="number" min="0.01" step="0.01" required /></label>
        <label>Demanda promedio diaria<input name="averageDailyDemand" type="number" min="0" step="0.01" required /></label>
        <label>Demanda máxima diaria<input name="maximumDailyDemand" type="number" min="0" step="0.01" required /></label>
        <label>Tiempo de entrega (días)<input name="leadTimeDays" type="number" min="0" step="1" required /></label>
      </div>
      <div className="form-actions">
        <button className="primary-button" type="submit" disabled={saving}>
          {saving ? 'Guardando…' : 'Guardar material'}
        </button>
      </div>
    </form>
  )
}

function MovementsScreen({
  movements,
  materials,
  locations,
  filter,
  setFilter,
  open,
  setOpen,
  type,
  setType,
  onSubmit,
  saving,
}: {
  movements: Movement[]
  materials: Material[]
  locations: Location[]
  filter: string
  setFilter: (value: string) => void
  open: boolean
  setOpen: (value: boolean) => void
  type: MovementType
  setType: (value: MovementType) => void
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
  saving: boolean
}) {
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Movimientos</h1>
          <p>Registro de entradas, salidas, traslados y ajustes con documento de origen.</p>
        </div>
        <button className="primary-button" type="button" onClick={() => setOpen(!open)}>
          <Icon name="plus" /> Nuevo movimiento
        </button>
      </div>
      {open && (
        <MovementForm
          materials={materials}
          locations={locations}
          type={type}
          setType={setType}
          onSubmit={onSubmit}
          saving={saving}
        />
      )}
      <section className="panel">
        <div className="list-toolbar">
          <SectionTitle
            title="Trazabilidad"
            description={`${movements.length} movimientos · historial ordenado del más reciente al más antiguo.`}
          />
          <label className="filter-field">
            Filtrar por material
            <select value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="">Todos los materiales</option>
              {materials.map((material) => (
                <option key={material.id} value={material.id}>{material.name}</option>
              ))}
            </select>
          </label>
        </div>
        <MovementTable movements={movements} />
      </section>
    </>
  )
}

function MovementForm({
  materials,
  locations,
  type,
  setType,
  onSubmit,
  saving,
}: {
  materials: Material[]
  locations: Location[]
  type: MovementType
  setType: (value: MovementType) => void
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
  saving: boolean
}) {
  return (
    <form className="panel data-form" onSubmit={onSubmit}>
      <SectionTitle
        title="Registrar movimiento"
        description="El stock se deriva del historial y se valida antes de guardar."
      />
      <div className="form-grid">
        <label>Tipo
          <select value={type} onChange={(event) => setType(event.target.value as MovementType)}>
            {Object.entries(movementLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>
        <label>Material
          <select name="materialId" required defaultValue="">
            <option value="" disabled>Seleccionar</option>
            {materials.map((material) => <option value={material.id} key={material.id}>{material.name} · {material.sku}</option>)}
          </select>
        </label>
        {(type === 'exit' || type === 'transfer') && (
          <label>Ubicación de origen
            <select name="fromLocationId" required defaultValue="">
              <option value="" disabled>Seleccionar</option>
              {locations.map((location) => <option value={location.id} key={location.id}>{location.name}</option>)}
            </select>
          </label>
        )}
        {(type === 'entry' || type === 'transfer' || type === 'adjustment') && (
          <label>{type === 'adjustment' ? 'Ubicación afectada' : 'Ubicación de destino'}
            <select name="toLocationId" required defaultValue="">
              <option value="" disabled>Seleccionar</option>
              {locations.map((location) => <option value={location.id} key={location.id}>{location.name}</option>)}
            </select>
          </label>
        )}
        <label>{type === 'adjustment' ? 'Ajuste (+ / −)' : `Cantidad (${type === 'entry' || type === 'exit' || type === 'transfer' ? 'unidades' : ''})`}
          <input name="quantity" type="number" step="0.01" required min={type === 'adjustment' ? undefined : '0.01'} placeholder={type === 'adjustment' ? '-2 o 2' : '0'} />
        </label>
        <label>Usuario responsable<input name="userName" required defaultValue="Equipo de bodega" /></label>
        <label>Documento de origen<input name="documentRef" placeholder="OC-1061 o VALE-2081" /></label>
        <label className="form-wide">Nota<input name="notes" placeholder="Detalle de recepción, consumo o traslado" /></label>
      </div>
      {type === 'adjustment' && <p className="form-hint">Usa un valor positivo para sumar existencias y uno negativo para descontarlas.</p>}
      <div className="form-actions">
        <button className="primary-button" type="submit" disabled={saving}>
          {saving ? 'Guardando…' : 'Guardar movimiento'}
        </button>
      </div>
    </form>
  )
}

function MovementTable({ movements }: { movements: Movement[] }) {
  if (!movements.length) return <EmptyState>No hay movimientos para este filtro.</EmptyState>

  return (
    <div className="table-scroll">
      <table className="data-table movement-table">
        <thead><tr><th>Material</th><th>Movimiento</th><th>Origen / destino</th><th className="numeric">Cantidad</th><th>Documento</th><th>Responsable</th><th>Fecha</th></tr></thead>
        <tbody>
          {movements.map((movement) => (
            <tr key={movement.id}>
              <td><strong className="primary-cell">{movement.material_name}</strong><span className="cell-subline">{movement.sku}</span></td>
              <td><span className={`movement-type type-${movement.movement_type}`}>{movementLabels[movement.movement_type]}</span></td>
              <td><span>{movement.from_location ?? '—'}{movement.to_location ? ` → ${movement.to_location}` : ''}</span><span className="cell-subline">{movement.notes ?? 'Sin nota adicional'}</span></td>
              <td className="numeric"><strong className="num primary-cell">{movement.movement_type === 'adjustment' && movement.quantity > 0 ? '+' : ''}{formatNumber(movement.quantity, 2)} {movement.unit}</strong></td>
              <td><span className="document-ref">{movement.document_ref ?? '—'}</span></td>
              <td>{movement.user_name}</td>
              <td className="date-cell">{formatDateTime(movement.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function OrdersScreen({
  orders,
  duplicates,
  materials,
  open,
  onToggle,
  onSubmit,
  saving,
}: {
  orders: PurchaseOrder[]
  duplicates: DuplicateOrder[]
  materials: Material[]
  open: boolean
  onToggle: () => void
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
  saving: boolean
}) {
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Órdenes de compra</h1>
          <p>Revisión de compras repetidas y trazabilidad por proveedor y artículo.</p>
        </div>
        <button className="primary-button" type="button" onClick={onToggle}>
          <Icon name="plus" /> Registrar OC
        </button>
      </div>
      <section className="panel duplicate-detail-panel">
        <SectionTitle
          title="Posibles duplicados"
          description={`Regla: mismo proveedor y material, hasta ${duplicates[0]?.rule.windowDays ?? 3} días entre fechas y diferencia de cantidad máxima de ${formatNumber((duplicates[0]?.rule.quantityTolerance ?? 0.2) * 100)}%.`}
        />
        {duplicates.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Orden A</th><th>Orden B</th><th>Proveedor</th><th>Material</th><th className="numeric">Cantidad A / B</th><th>Días entre órdenes</th><th className="numeric">Valor expuesto*</th></tr></thead>
              <tbody>
                {duplicates.map((pair) => (
                  <tr key={`${pair.earlierOrder.id}-${pair.laterOrder.id}`}>
                    <td><span className="document-ref">{pair.earlierOrder.order_number}</span><span className="cell-subline">{formatDate(pair.earlierOrder.ordered_on)}</span></td>
                    <td><span className="document-ref">{pair.laterOrder.order_number}</span><span className="cell-subline">{formatDate(pair.laterOrder.ordered_on)}</span></td>
                    <td>{pair.earlierOrder.supplier}</td>
                    <td>{pair.earlierOrder.material_name}</td>
                    <td className="numeric">{formatNumber(pair.earlierOrder.quantity)} / {formatNumber(pair.laterOrder.quantity)} {pair.earlierOrder.unit}</td>
                    <td>{formatNumber(pair.daysApart)}</td>
                    <td className="numeric">{formatCurrency(Math.min(pair.earlierOrder.quantity * pair.earlierOrder.unit_price, pair.laterOrder.quantity * pair.laterOrder.unit_price))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState>No hay compras que coincidan con la regla definida.</EmptyState>
        )}
        <p className="table-footnote">* Monto de la menor orden del par; señal de revisión, no pérdida confirmada.</p>
      </section>
      {open && (
        <PurchaseOrderForm materials={materials} onSubmit={onSubmit} saving={saving} />
      )}
      <section className="panel">
        <SectionTitle title="Historial de órdenes" description={`${orders.length} órdenes registradas en la base de datos.`} />
        <div className="table-scroll">
          {orders.length ? (
            <table className="data-table">
              <thead><tr><th>Orden</th><th>Proveedor</th><th>Material</th><th className="numeric">Cantidad</th><th className="numeric">Precio unitario</th><th className="numeric">Total</th><th>Fecha</th></tr></thead>
              <tbody>{orders.map((order) => <tr key={order.id}>
                <td className="document-ref">{order.order_number}</td><td>{order.supplier}</td><td>{order.material_name}</td>
                <td className="numeric">{formatNumber(order.quantity)} {order.unit}</td><td className="numeric">{formatCurrency(order.unit_price)}</td>
                <td className="numeric">{formatCurrency(order.quantity * order.unit_price)}</td><td>{formatDate(order.ordered_on)}</td>
              </tr>)}</tbody>
            </table>
          ) : <EmptyState>No hay órdenes registradas.</EmptyState>}
        </div>
      </section>
    </>
  )
}

function PurchaseOrderForm({
  materials,
  onSubmit,
  saving,
}: {
  materials: Material[]
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
  saving: boolean
}) {
  return (
    <form className="panel data-form" onSubmit={onSubmit}>
      <SectionTitle title="Registrar orden de compra" description="Se conserva el histórico para el análisis de duplicidad." />
      <div className="form-grid">
        <label>Número de OC<input name="orderNumber" required placeholder="OC-1103" /></label>
        <label>Proveedor<input name="supplier" required placeholder="Proveedor A" /></label>
        <label>Material<select name="materialId" required defaultValue=""><option value="" disabled>Seleccionar</option>{materials.map((material) => <option value={material.id} key={material.id}>{material.name}</option>)}</select></label>
        <label>Cantidad<input name="quantity" type="number" min="0.01" step="0.01" required /></label>
        <label>Precio unitario (₡)<input name="unitPrice" type="number" min="0" step="0.01" required /></label>
        <label>Fecha de la orden<input name="orderedOn" type="date" required /></label>
      </div>
      <div className="form-actions"><button className="primary-button" type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar orden'}</button></div>
    </form>
  )
}

function AlertsScreen({
  alerts,
  onNewMovement,
}: {
  alerts: ReorderAlert[]
  onNewMovement: () => void
}) {
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Alertas de reorden</h1>
          <p>El backend revisa el stock al registrar movimientos y cada cinco minutos.</p>
        </div>
        <button className="primary-button" type="button" onClick={onNewMovement}>
          <Icon name="plus" /> Registrar movimiento
        </button>
      </div>
      <section className="panel">
        <SectionTitle
          title="Pendientes de reposición"
          description={`${alerts.length} ubicaciones activas · PR = demanda diaria × plazo + stock de seguridad.`}
        />
        {alerts.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Material</th><th>Ubicación</th><th className="numeric">Stock actual</th><th className="numeric">Stock seguridad</th><th className="numeric">Punto reorden</th><th>Plazo</th><th>Estado</th></tr></thead>
              <tbody>{alerts.map((alert) => <tr key={alert.id}>
                <td><strong className="primary-cell">{alert.material_name}</strong><span className="cell-subline">{alert.sku}</span></td>
                <td>{alert.location_name}</td>
                <td className="numeric"><strong className="num">{formatNumber(alert.current_stock)} {alert.unit}</strong></td>
                <td className="numeric">{formatNumber(alert.safety_stock)} {alert.unit}</td>
                <td className="numeric">{formatNumber(alert.reorder_point)} {alert.unit}</td>
                <td>{formatNumber(alert.lead_time_days)} días</td>
                <td><span className="status-pill status-warning">Reordenar</span></td>
              </tr>)}</tbody>
            </table>
          </div>
        ) : <EmptyState>Todo el stock está por encima de su punto de reorden.</EmptyState>}
      </section>
    </>
  )
}

export default App
