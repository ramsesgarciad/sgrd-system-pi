export type Product = {
  id?: number
  codigo: string
  tipo: string
  contenido: string
  pesoOriginal: number
  linea: number
  operadorOriginal: string
  fechaOriginal: string
  turno: number
  estado?: string
}

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || ""
export const isApiConfigured = () => Boolean(API_BASE_URL)

function getRuntimeToken(): string | undefined {
  try {
    if (typeof window !== "undefined") {
      const t = window.localStorage.getItem("auth_token") || undefined
      if (t) return t
    }
  } catch {}
  return process.env.NEXT_PUBLIC_API_TOKEN || undefined
}

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  if (!API_BASE_URL) throw new Error("API base URL is not configured")
  const url = `${API_BASE_URL.replace(/\/$/, "")}/${path.replace(/^\//, "")}`
  const token = getRuntimeToken()
  const res = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options?.headers || {}),
    },
    ...options,
  })
  if (!res.ok) {
    const text = await res.text().catch(() => "")
    throw new Error(`API ${res.status}: ${text || res.statusText}`)
  }
  // Try to parse JSON, allow empty
  const text = await res.text()
  return (text ? JSON.parse(text) : (undefined as unknown)) as T
}

export async function login(payload: { username: string; password: string }): Promise<string> {
  if (!API_BASE_URL) throw new Error("API base URL is not configured")
  const envPath = (process.env.NEXT_PUBLIC_AUTH_LOGIN_PATH || "").trim()
  const candidates = (envPath ? [envPath] : ["auth/login", "login", "token", "auth/token"]).flatMap((p) => [
    p.replace(/\/$/, ""),
    `${p.replace(/\/$/, "")}/`,
  ])
  const errors: string[] = []
  for (const path of candidates) {
    // Try JSON first
    try {
      const data = await apiFetch<any>(path, {
        method: "POST",
        body: JSON.stringify({ username: payload.username, password: payload.password }),
      })
      const token = String((data?.access_token ?? data?.token ?? "")).trim()
      if (!token) throw new Error("Token vacío en respuesta")
      if (typeof window !== "undefined") window.localStorage.setItem("auth_token", token)
      return token
    } catch (e: any) {
      const msg = String(e?.message || "")
      errors.push(`JSON ${path}: ${msg}`)
      // Fallthrough to try form-encoded
    }
    // OAuth2 Password style (application/x-www-form-urlencoded)
    try {
      const body = new URLSearchParams()
      body.set("username", payload.username)
      body.set("password", payload.password)
      body.set("grant_type", "password")
      const url = `${API_BASE_URL.replace(/\/$/, "")}/${path.replace(/^\//, "")}`
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      })
      if (!res.ok) {
        const t = await res.text().catch(() => "")
        throw new Error(`API ${res.status}: ${t || res.statusText}`)
      }
      const data = await res.json().catch(() => ({}))
      const token = String((data?.access_token ?? data?.token ?? "")).trim()
      if (!token) throw new Error("Token vacío en respuesta")
      if (typeof window !== "undefined") window.localStorage.setItem("auth_token", token)
      return token
    } catch (e: any) {
      const msg = String(e?.message || "")
      errors.push(`FORM ${path}: ${msg}`)
    }
  }
  throw new Error(`No se pudo iniciar sesión. Verifique NEXT_PUBLIC_AUTH_LOGIN_PATH. Intentados: ${candidates.join(", ")}. Errores: ${errors.join(" | ")}`)
}

export function logout() {
  try {
    if (typeof window !== "undefined") window.localStorage.removeItem("auth_token")
  } catch {}
}

export type InventorySummaryRow = {
  product_id: number
  product_name: string
  warehouse_id: number
  warehouse_name: string
  total_kg: number
}

export async function getInventorySummary(params?: {
  warehouse_id?: number
  product_id?: number
}): Promise<InventorySummaryRow[]> {
  if (!API_BASE_URL) return []
  const q: string[] = []
  if (params?.warehouse_id) q.push(`warehouse_id=${encodeURIComponent(String(params.warehouse_id))}`)
  if (params?.product_id) q.push(`product_id=${encodeURIComponent(String(params.product_id))}`)
  const qs = q.length ? `?${q.join("&")}` : ""
  const data = await apiFetch<any>(`inventory/summary${qs}`)
  return Array.isArray(data) ? (data as InventorySummaryRow[]) : []
}

export async function createInventoryMovement(payload: {
  product_id: number
  warehouse_id: number
  type: "entrada" | "salida" | "desecho"
  quantity_kg: number
  notes?: string
}): Promise<void> {
  if (!API_BASE_URL) return
  await apiFetch(`inventory/movements`, {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function getInventoryMovements(params?: {
  mtype?: "entrada" | "salida" | "desecho"
  date_from?: string
  date_to?: string
  product_id?: number
  warehouse_id?: number
  limit?: number
  offset?: number
}): Promise<any[]> {
  if (!API_BASE_URL) return []
  const q: string[] = []
  if (params?.mtype) q.push(`mtype=${encodeURIComponent(params.mtype)}`)
  if (params?.date_from) q.push(`date_from=${encodeURIComponent(params.date_from)}`)
  if (params?.date_to) q.push(`date_to=${encodeURIComponent(params.date_to)}`)
  if (params?.product_id) q.push(`product_id=${encodeURIComponent(String(params.product_id))}`)
  if (params?.warehouse_id) q.push(`warehouse_id=${encodeURIComponent(String(params.warehouse_id))}`)
  if (params?.limit) q.push(`limit=${encodeURIComponent(String(params.limit))}`)
  if (params?.offset) q.push(`offset=${encodeURIComponent(String(params.offset))}`)
  const qs = q.length ? `?${q.join("&")}` : ""
  const data = await apiFetch<any>(`inventory/movements${qs}`)
  return Array.isArray(data) ? data : []
}

export async function getProductByCode(code: string): Promise<Product | null> {
  if (!API_BASE_URL) return null
  // Backend real: FastAPI en /api/weighing-records/qr/:unique_id
  try {
    const data = await apiFetch<any>(`weighing-records/qr/${encodeURIComponent(code)}`)
    // Mapear a tipo Product usado por la UI
    // data: WeighingRecordResponse
    const lineaNum = parseInt(String(data?.production_line ?? "").replace(/\D+/g, ""), 10)
    const turnoNum = parseInt(String(data?.shift ?? "").replace(/\D+/g, ""), 10)
    const mapped: Product = {
      id: data?.id,
      codigo: String(data?.unique_id ?? code),
      tipo: String(data?.product_type_name ?? data?.product_name ?? ""),
      contenido: String(data?.product_name ?? ""),
      pesoOriginal: Number(data?.weight_kg ?? 0),
      linea: Number.isFinite(lineaNum) ? lineaNum : 0,
      operadorOriginal: String(data?.operator_name ?? ""),
      fechaOriginal: String(data?.timestamp ?? ""),
      turno: Number.isFinite(turnoNum) ? turnoNum : 0,
      estado: String((data?.status ?? data?.state ?? "")).toLowerCase(),
    }
    return mapped
  } catch (e) {
    // 404 u otro error => null para que UI maneje mensaje
    return null
  }
}

export async function saveValidation(payload: {
  codigo?: string // unique_id del QR
  categoria?: string // no aplica en backend actual
  pesoValidacion: number
  operadorCodigo: string // received_by_key (clave de empleado)
  forzarDecomiso?: boolean
  observaciones?: string
}): Promise<void> {
  if (!API_BASE_URL) return
  if (!payload.codigo) throw new Error("Falta 'codigo' (unique_id)")
  // 1) Resolver record_id a partir del QR
  const rec = await apiFetch<any>(`weighing-records/qr/${encodeURIComponent(payload.codigo)}`)
  const recordId = rec?.id
  if (!recordId) throw new Error("No se pudo resolver el registro para validar")
  // 2) PUT /api/weighing-records/{record_id}/validate
  const body = {
    received_weight: Number(payload.pesoValidacion ?? 0),
    received_by_key: String(payload.operadorCodigo ?? ""),
    notes: payload.observaciones ?? undefined,
    salida: payload.forzarDecomiso ? "decomiso" : undefined,
  }
  try {
    await apiFetch(`weighing-records/${recordId}/validate`, {
      method: "PUT",
      body: JSON.stringify(body),
    })
  } catch (e: any) {
    const raw = String(e?.message || "")
    // Intentar extraer detail del backend
    let detail = raw
    const m = raw.match(/"detail"\s*:\s*"([^"]+)"/)
    if (m && m[1]) detail = m[1]
    // Normalizar mensajes a español y referir al número de registro (unique_id)
    const code = String(payload.codigo)
    if (/Record\s+\d+\s+is not in 'pendiente' state\.?/i.test(detail)) {
      detail = `El registro ${code} no está en estado PENDIENTE.`
    } else if (/Employee with key\s+(.+?)\s+not found/i.test(detail)) {
      const km = detail.match(/Employee with key\s+(.+?)\s+not found/i)
      const k = km ? km[1] : payload.operadorCodigo
      detail = `Operador con clave ${k} no encontrado para el registro ${code}.`
    } else if (/not found/i.test(detail) && /weighing[-_ ]records/i.test(raw)) {
      detail = `Registro ${code} no encontrado.`
    }
    throw new Error(detail)
  }
}

// Salida por desecho manual (sin etiqueta/unique_id)
export async function saveManualWaste(payload: {
  categoria: string
  pesoValidacion: number
  operadorCodigo: string
  forzarDecomiso?: boolean
  observaciones?: string
}): Promise<void> {
  if (!API_BASE_URL) return
  const envPaths = (process.env.NEXT_PUBLIC_MANUAL_WASTE_PATH || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
  const candidates = envPaths.length
    ? envPaths
    : [
        "waste-outputs",
        "wastes",
        "wastes/manual",
        "waste/manual",
        "scrap-outputs",
        "decomisos",
      ]
  const methodFromEnv = (process.env.NEXT_PUBLIC_MANUAL_WASTE_METHOD || "").toUpperCase()
  const methods = methodFromEnv ? [methodFromEnv] : ["POST", "PUT"]

  const body: any = {
    category: payload.categoria,
    quantity_kg: Number(payload.pesoValidacion ?? 0),
    received_by_key: String(payload.operadorCodigo ?? ""),
    notes: payload.observaciones ?? undefined,
  }
  if (payload.forzarDecomiso) body.salida = "decomiso"

  const errors: string[] = []
  for (const path of candidates) {
    const pathVariants = [path.replace(/\/$/, ""), `${path.replace(/\/$/, "")}/`]
    for (const p of pathVariants) {
      for (const method of methods) {
        try {
          await apiFetch(p, { method, body: JSON.stringify(body) })
          return
        } catch (e: any) {
          const msg = String(e?.message || "")
          errors.push(`${method} ${p}: ${msg}`)
          // Si no es 404/405, detener y mostrar error inmediato
          if (!/\b(404|Not\s*Found|405|Method\s*Not\s*Allowed)\b/i.test(msg)) {
            const tried = `${method} ${p}`
            throw new Error(`Error al enviar desecho manual a ${tried}: ${msg}`)
          }
        }
      }
    }
  }
  const tried = candidates.join(", ")
  throw new Error(
    `Endpoint de salida manual no encontrado. Configure NEXT_PUBLIC_MANUAL_WASTE_PATH y/o NEXT_PUBLIC_MANUAL_WASTE_METHOD. Intentados: ${tried}. Errores: ${errors.join(
      " | ",
    )}`,
  )
}

// Salida de inventario manual (sin etiqueta)
export async function saveInventoryOutput(payload: {
  categoria: string
  cantidadKg: number
  operadorCodigo?: string
  observaciones?: string
}): Promise<void> {
  if (!API_BASE_URL) return
  const INVENTORY_OUTPUT_PATH = process.env.NEXT_PUBLIC_INVENTORY_OUTPUT_PATH || "inventory-outputs"
  const body: any = {
    category: payload.categoria,
    quantity_kg: Number(payload.cantidadKg ?? 0),
    received_by_key: payload.operadorCodigo ? String(payload.operadorCodigo) : undefined,
    notes: payload.observaciones ?? undefined,
  }
  try {
    await apiFetch(INVENTORY_OUTPUT_PATH, {
      method: "POST",
      body: JSON.stringify(body),
    })
  } catch (e: any) {
    const raw = String(e?.message || "")
    let detail = raw
    const m = raw.match(/"detail"\s*:\s*"([^"]+)"/)
    if (m && m[1]) detail = m[1]
    if (/not found/i.test(detail)) {
      detail = "Endpoint de salida de inventario no encontrado. Configure NEXT_PUBLIC_INVENTORY_OUTPUT_PATH."
    }
    throw new Error(detail)
  }
}
