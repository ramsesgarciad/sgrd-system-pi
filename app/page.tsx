"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ArrowLeft, Package, Trash2, Scan, Search, Check, Scale, CheckCircle, LogOut, User } from "lucide-react"
import {
  getProductByCode,
  saveValidation,
  saveManualWaste,
  saveInventoryOutput,
  getInventorySummary,
  createInventoryMovement,
  login,
  logout,
  type InventorySummaryRow,
  type Product,
  isApiConfigured,
} from "@/lib/api"

const PRODUCTOS_REALES = [
  {
    codigo: "001",
    tipo: "SODA AVIVA 30g",
    contenido: "GALLETA DE SODA",
    pesoOriginal: 42.864444,
    linea: 8,
    operadorOriginal: "Hiroshi Yamanaka",
    fechaOriginal: "7/22/2025, 9:20:55 AM",
    turno: 1,
  },
  {
    codigo: "002",
    tipo: "BIZCOCHO PREMIUM 50g",
    contenido: "BIZCOCHO",
    pesoOriginal: 35.123456,
    linea: 3,
    operadorOriginal: "Maria Rodriguez",
    fechaOriginal: "7/22/2025, 8:15:30 AM",
    turno: 1,
  },
  {
    codigo: "003",
    tipo: "GALLETA LECHE 40g",
    contenido: "GALLETA DE LECHE",
    pesoOriginal: 28.56789,
    linea: 5,
    operadorOriginal: "Carlos Mendez",
    fechaOriginal: "7/22/2025, 9:45:12 AM",
    turno: 1,
  },
  {
    codigo: "004",
    tipo: "GALLETA DULCE 35g",
    contenido: "GALLETA DULCE",
    pesoOriginal: 31.234567,
    linea: 2,
    operadorOriginal: "Ana Silva",
    fechaOriginal: "7/22/2025, 10:20:45 AM",
    turno: 1,
  },
  {
    codigo: "005",
    tipo: "GALLETA SALADA 45g",
    contenido: "GALLETA SALADA",
    pesoOriginal: 39.876543,
    linea: 6,
    operadorOriginal: "Luis Garcia",
    fechaOriginal: "7/22/2025, 11:10:20 AM",
    turno: 1,
  },
  {
    codigo: "006",
    tipo: "MASA MOLIDO 60g",
    contenido: "MASA MALIDO",
    pesoOriginal: 45.678901,
    linea: 4,
    operadorOriginal: "Sofia Martinez",
    fechaOriginal: "7/22/2025, 8:30:15 AM",
    turno: 1,
  },
]

const CATEGORIAS_DESECHO = [
  "BIZCOCHO",
  "GALLETA DE LECHE",
  "GALLETA DE SODA",
  "GALLETA DULCE",
  "GALLETA SALADA",
  "MASA MALIDO",
]

type Screen =
  | "home"
  | "inventory-scan"
  | "inventory-details"
  | "waste-options"
  | "waste-scan"
  | "waste-manual"
  | "waste-quantity"
  | "waste-details"
  | "inventory-out"
  | "inventory-out-quantity"
  | "movement-select"
  | "movement-quantity"
  | "login"
  | "success"
  | "numeric-keypad"

export default function InventoryApp() {
  const [currentScreen, setCurrentScreen] = useState<Screen>("home")
  const [scannedCode, setScannedCode] = useState("")
  const [selectedProduct, setSelectedProduct] = useState<(typeof PRODUCTOS_REALES)[0] | null>(null)
  const [selectedCategory, setSelectedCategory] = useState("")
  const [quantity, setQuantity] = useState("")
  const [validationWeight, setValidationWeight] = useState("")
  const [operatorCode, setOperatorCode] = useState("")
  const [selectedWarehouse, setSelectedWarehouse] = useState("")
  const [outputQuantity, setOutputQuantity] = useState("")
  const [forceWaste, setForceWaste] = useState(false)
  const [balanceWeight, setBalanceWeight] = useState(0)
  const [isManualFlow, setIsManualFlow] = useState(false)
  const [keypadTarget, setKeypadTarget] = useState<"operator" | "weight" | "outQty" | null>(null)
  const [keypadValue, setKeypadValue] = useState("")
  const [prevScreen, setPrevScreen] = useState<Screen | null>(null)
  const [pendingAction, setPendingAction] = useState<null | "waste" | "movement">(null)
  const [manualBalance, setManualBalance] = useState(false)
  const [balanceInput, setBalanceInput] = useState("")
  const [labelConfirmed, setLabelConfirmed] = useState(false)
  const [scanError, setScanError] = useState<string>("")
  const [validationError, setValidationError] = useState<string>("")
  const [isSaving, setIsSaving] = useState(false)
  const WEIGHT_TOLERANCE_KG = 0.2

  // Inventory movements state
  const [movementType, setMovementType] = useState<"desecho" | "salida" | null>(null)
  const [summary, setSummary] = useState<InventorySummaryRow[]>([])
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [summaryError, setSummaryError] = useState("")
  const [selectedSummary, setSelectedSummary] = useState<InventorySummaryRow | null>(null)

  // Auth state
  const [authToken, setAuthToken] = useState<string | null>(null)
  const [authUser, setAuthUser] = useState<string | null>(null)
  const [nowStr, setNowStr] = useState<string>("")
  const [terminalName, setTerminalName] = useState<string>(process.env.NEXT_PUBLIC_TERMINAL_NAME || "Terminal")
  useEffect(() => {
    try {
      if (typeof window !== "undefined") {
        const t = window.localStorage.getItem("auth_token")
        setAuthToken(t)
        const u = window.localStorage.getItem("auth_user")
        setAuthUser(u)
        setNowStr(new Date().toLocaleTimeString())
        const int = setInterval(() => setNowStr(new Date().toLocaleTimeString()), 1000)
        if (!process.env.NEXT_PUBLIC_TERMINAL_NAME) {
          setTerminalName(window.location.hostname)
        }
        return () => clearInterval(int)
      }
    } catch {}
  }, [])

  useEffect(() => {
    const interval = setInterval(() => {
      setBalanceWeight((prev) => {
        if (manualBalance) return prev
        const baseWeight = selectedProduct ? selectedProduct.pesoOriginal : 25.5
        const variation = (Math.random() - 0.5) * 0.1
        return Math.max(0, baseWeight + variation)
      })
    }, 1000)

    return () => clearInterval(interval)
  }, [selectedProduct, manualBalance])

  useEffect(() => {
    // Load inventory summary when entering movement-select
    const load = async () => {
      setSummaryLoading(true)
      setSummaryError("")
      try {
        const rows = await getInventorySummary()
        setSummary(Array.isArray(rows) ? rows : [])
      } catch (e: any) {
        const msg = e?.message || "No se pudo cargar inventario"
        setSummaryError(msg)
      } finally {
        setSummaryLoading(false)
      }
    }
    if (currentScreen === "movement-select") {
      load()
    }
  }, [currentScreen])

  const handleScan = async (code: string) => {
    const trimmed = code.trim()
    if (!trimmed) return
    setScanError("")
    // Try API first (if configured), then fallback to local mock
    let product: Product | null = null
    try {
      product = await getProductByCode(trimmed)
    } catch (e) {
      console.error("Error consultando API:", e)
    }
    if (!product && !isApiConfigured()) {
      product = PRODUCTOS_REALES.find((p) => p.codigo === trimmed) || null
    }
    if (product) {
      // Si el registro no está pendiente, mostrar mensaje y no continuar
      const estado = (product as any).estado as string | undefined
      if (estado && estado.toLowerCase() !== "pendiente") {
        setScanError(`El registro ${product.codigo} no está en estado PENDIENTE.`)
        return
      }
      setSelectedProduct(product)
      setValidationWeight(product.pesoOriginal.toString())
      setLabelConfirmed(false)
      if (currentScreen === "inventory-scan") {
        setCurrentScreen("inventory-details")
      } else {
        setIsManualFlow(false)
        setCurrentScreen("waste-details")
      }
    } else {
      setScanError("Producto no encontrado para el código ingresado")
    }
  }

  // Selección de ítem (contenido + almacén) para movimiento
  if (currentScreen === "movement-select") {
    const title = movementType === "salida" ? "Salida de Inventario" : "Desecho"
    return renderWithBalance(
      <div className="max-w-3xl mx-auto h-full flex flex-col justify-center">
        <Button onClick={() => setCurrentScreen("home")} variant="ghost" className="mb-6 text-lg">
          <ArrowLeft className="mr-2 h-6 w-6" />
          Volver
        </Button>

        <Card className="border-2">
          <CardHeader>
            <CardTitle className="text-2xl">{title} - Seleccionar Inventario</CardTitle>
          </CardHeader>
          <CardContent>
            {summaryError && <div className="text-red-600 mb-4">{summaryError}</div>}
            {summaryLoading ? (
              <div className="text-muted-foreground">Cargando inventario...</div>
            ) : summary.length === 0 ? (
              <div className="text-muted-foreground">No hay inventario disponible.</div>
            ) : (
              <div className="grid grid-cols-2 gap-4">
                {summary.map((row) => {
                  const isZero = Number(row.total_kg) <= 0
                  return (
                    <Card
                      key={`${row.product_id}-${row.warehouse_id}`}
                      className={`transition-all border-2 ${
                        isZero ? "opacity-60 cursor-not-allowed" : "cursor-pointer hover:border-blue-400"
                      }`}
                      onClick={() => {
                        if (isZero) return
                        setSelectedSummary(row)
                        setCurrentScreen("movement-quantity")
                      }}
                    >
                      <CardContent className="p-4">
                        <div className="font-semibold">{row.product_name}</div>
                        <div className="text-sm text-muted-foreground">{row.warehouse_name}</div>
                        <div className={`mt-2 font-medium ${isZero ? "text-slate-500" : "text-blue-700"}`}>
                          Disp.: {Number(row.total_kg).toFixed(2)} kg
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>,
    )
  }

  // Cantidad + operador para movimiento
  if (currentScreen === "movement-quantity" && selectedSummary && movementType) {
    const btnColor = movementType === "salida" ? "bg-amber-600 hover:bg-amber-700" : "bg-red-600 hover:bg-red-700"
    const title = movementType === "salida" ? "Salida de Inventario" : "Desecho"
    return renderWithBalance(
      <div className="max-w-xl mx-auto h-full flex flex-col justify-center">
        <Button onClick={() => setCurrentScreen("movement-select")} variant="ghost" className="mb-6 text-lg">
          <ArrowLeft className="mr-2 h-6 w-6" />
          Volver
        </Button>

        <Card className="border-2">
          <CardHeader>
            <CardTitle className="text-2xl">{title}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <Label className="text-lg text-muted-foreground">Inventario Seleccionado</Label>
              <p className="text-xl font-bold">
                {selectedSummary.product_name}
                <span className="text-base text-muted-foreground"> — {selectedSummary.warehouse_name}</span>
              </p>
              <div className="text-sm text-muted-foreground">Disponible: {Number(selectedSummary.total_kg).toFixed(2)} kg</div>
            </div>

            <div>
              <Label className="text-lg">Cantidad (kg) desde balanza</Label>
              <div className={`w-full h-16 text-2xl flex items-center px-4 border-2 rounded-md bg-amber-50 border-amber-400 font-semibold`}>
                {balanceWeight.toFixed(2)} kg
              </div>
            </div>

            {/* Se solicita código al guardar */}

            <div className="flex gap-4">
              <Button onClick={() => setCurrentScreen("movement-select")} variant="outline" className="flex-1 h-14 text-lg">
                Cancelar
              </Button>
              <Button
                onClick={async () => {
                  setValidationError("")
                  const qty = Number(balanceWeight || 0)
                  if (!qty || qty <= 0) {
                    setValidationError("Ingrese una cantidad válida")
                    return
                  }
                  if (qty > Number(selectedSummary.total_kg || 0)) {
                    setValidationError("Cantidad excede disponible")
                    return
                  }
                  if (!operatorCode) {
                    setPendingAction("movement")
                    openKeypad("operator")
                    return
                  }
                  try {
                    setIsSaving(true)
                    await createInventoryMovement({
                      product_id: selectedSummary.product_id,
                      warehouse_id: selectedSummary.warehouse_id,
                      type: movementType,
                      quantity_kg: qty,
                    })
                    setCurrentScreen("success")
                    setTimeout(() => {
                      resetApp()
                    }, 3000)
                  } catch (e: any) {
                    const msg = e?.message || "Error al registrar movimiento"
                    setValidationError(msg)
                  } finally {
                    setIsSaving(false)
                  }
                }}
                className={`flex-1 h-14 text-xl disabled:opacity-60 ${btnColor}`}
                disabled={isSaving}
              >
                <Check className="mr-2 h-6 w-6" />
                {isSaving ? "Guardando..." : "Guardar"}
              </Button>
            </div>
            {validationError && <div className="text-red-600 text-base mt-2">{validationError}</div>}
          </CardContent>
        </Card>
      </div>,
    )
  }
  // Pantalla de salida de inventario manual (se mueve más abajo tras helpers)

  const handleManualCategorySelect = (category: string) => {
    setSelectedCategory(category)
    setIsManualFlow(true)
    setCurrentScreen("waste-quantity")
  }

  const handleValidation = async () => {
    setValidationError("")
    setIsSaving(true)
    if (!operatorCode.trim()) {
      setIsSaving(false)
      setPendingAction("waste")
      openKeypad("operator")
      return
    }
    // Peso tomado desde la balanza
    const peso = Number(balanceWeight || 0)
    try {
      if (isManualFlow) {
        await saveManualWaste({
          categoria: selectedCategory,
          pesoValidacion: peso,
          operadorCodigo: operatorCode,
          forzarDecomiso: forceWaste,
        })
      } else {
        await saveValidation({
          codigo: selectedProduct?.codigo,
          pesoValidacion: peso,
          operadorCodigo: operatorCode,
          forzarDecomiso: forceWaste,
        })
      }
      setCurrentScreen("success")
      setTimeout(() => {
        resetApp()
      }, 3000)
    } catch (e: any) {
      const msg = e?.message || "Error al validar. Verifique los datos."
      setValidationError(msg)
    } finally {
      setIsSaving(false)
    }
  }

  // Manejo de salida de inventario manual (por categoría)
  const handleInventoryOutput = async () => {
    setValidationError("")
    setIsSaving(true)
    if (!selectedCategory) {
      setIsSaving(false)
      setValidationError("Seleccione una categoría")
      return
    }
    if (!outputQuantity) {
      setIsSaving(false)
      setValidationError("Ingrese la cantidad a retirar")
      openKeypad("outQty")
      return
    }
    try {
      await saveInventoryOutput({
        categoria: selectedCategory,
        cantidadKg: Number(outputQuantity || 0),
        operadorCodigo: operatorCode || undefined,
      })
      setCurrentScreen("success")
      setTimeout(() => {
        resetApp()
      }, 3000)
    } catch (e: any) {
      const msg = e?.message || "Error al registrar salida."
      setValidationError(msg)
    } finally {
      setIsSaving(false)
    }
  }

  const resetApp = () => {
    setCurrentScreen("home")
    setScannedCode("")
    setSelectedProduct(null)
    setSelectedCategory("")
    setQuantity("")
    setValidationWeight("")
    setOperatorCode("")
    setSelectedWarehouse("")
    setOutputQuantity("")
    setForceWaste(false)
    setIsManualFlow(false)
    setKeypadTarget(null)
    setKeypadValue("")
    setLabelConfirmed(false)
    setScanError("")
    setValidationError("")
    setIsSaving(false)
  }

  function openKeypad(target: "operator" | "weight" | "outQty") {
    setKeypadTarget(target)
    setKeypadValue(target === "operator" ? operatorCode : target === "weight" ? validationWeight : outputQuantity)
    setPrevScreen(currentScreen)
    setCurrentScreen("numeric-keypad")
  }

  function handleKeypadInput(value: string) {
    if (value === "delete") {
      setKeypadValue((prev) => prev.slice(0, -1))
    } else if (value === "clear") {
      setKeypadValue("")
    } else if (value === "confirm") {
      if (keypadTarget === "operator") {
        setOperatorCode(keypadValue)
      } else if (keypadTarget === "weight") {
        setValidationWeight(keypadValue)
      } else if (keypadTarget === "outQty") {
        setOutputQuantity(keypadValue)
      }
      // Volver a la pantalla previa al keypad
      const backTo = prevScreen ?? "home"
      setCurrentScreen(backTo)
      setKeypadTarget(null)
      setPrevScreen(null)
      // Si había una acción pendiente (guardar) y acabamos de capturar operador, ejecútala
      if (value === "confirm" && pendingAction && keypadTarget === "operator") {
        const action = pendingAction
        setPendingAction(null)
        // Ejecutar después de que la pantalla regrese
        setTimeout(() => {
          if (action === "waste") {
            handleValidation()
          } else if (action === "movement") {
            // Lógica de guardado de movimiento desde el estado actual
            // Reutilizamos el botón de guardar invocando la función inline
            // Implementamos aquí una llamada equivalente
            const qty = Number(balanceWeight || 0)
            if (!qty || qty <= 0) {
              setValidationError("Ingrese una cantidad válida")
              return
            }
            if (selectedSummary && qty > Number(selectedSummary.total_kg || 0)) {
              setValidationError("Cantidad excede disponible")
              return
            }
            if (!operatorCode) {
              setValidationError("Ingrese el código de operador")
              return
            }
            if (selectedSummary && movementType) {
              ;(async () => {
                try {
                  setIsSaving(true)
                  await createInventoryMovement({
                    product_id: selectedSummary.product_id,
                    warehouse_id: selectedSummary.warehouse_id,
                    type: movementType,
                    quantity_kg: qty,
                  })
                  setCurrentScreen("success")
                  setTimeout(() => {
                    resetApp()
                  }, 3000)
                } catch (e: any) {
                  const msg = e?.message || "Error al registrar movimiento"
                  setValidationError(msg)
                } finally {
                  setIsSaving(false)
                }
              })()
            }
          }
        }, 50)
      }
    } else {
      setKeypadValue((prev) => prev + value)
    }
  }

  function renderWithBalance(content: React.ReactNode) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        {/* Barra superior */}
        <div className="w-full border-b bg-white/80 backdrop-blur supports-[backdrop-filter]:bg-white/60">
          <div className="max-w-7xl mx-auto px-4 py-2 flex items-center justify-between">
            <div className="flex items-center gap-4 text-sm">
              <div className="font-semibold">{terminalName}</div>
              <div className="text-slate-500">{nowStr}</div>
            </div>
            <div className="flex items-center gap-3">
              {authToken ? (
                <>
                  <div className="flex items-center gap-2 text-sm text-slate-700">
                    <User className="h-4 w-4" />
                    <span className="font-medium">{authUser || "Usuario"}</span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      logout()
                      setAuthToken(null)
                      setAuthUser(null)
                      setCurrentScreen("login")
                    }}
                    className="h-8 px-2"
                    title="Cerrar sesión"
                  >
                    <LogOut className="h-4 w-4" />
                  </Button>
                </>
              ) : (
                <div className="text-sm text-red-600">No autenticado</div>
              )}
            </div>
          </div>
        </div>

        {/* Cuerpo con balanza + contenido */}
        <div className="flex flex-1">
          {/* Balanza - Lado Izquierdo */}
          <div className="w-1/3 bg-slate-100 p-6 flex flex-col justify-center items-center border-r-4 border-blue-500">
            <div className="text-center">
              <Scale className="h-20 w-20 text-blue-600 mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-slate-800 mb-3">BALANZA</h2>
              <div className="bg-black text-green-400 p-10 rounded-xl font-mono text-center mb-6 shadow-lg">
                <div className="text-6xl font-extrabold tracking-wider">{balanceWeight.toFixed(2)} kg</div>
                <div className="text-base mt-3">PESO ACTUAL</div>
              </div>
              <div className="text-sm text-slate-600">Actualización automática</div>
              <div className="mt-4 w-full max-w-xs mx-auto text-left">
                <Label className="text-sm">Simular peso (kg)</Label>
                <div className="flex gap-2 mt-1">
                  <Input
                    value={balanceInput}
                    onChange={(e) => setBalanceInput(e.target.value)}
                    placeholder={balanceWeight.toFixed(2)}
                    inputMode="decimal"
                    className="h-10"
                  />
                  <Button
                    onClick={() => {
                      const v = Number(balanceInput)
                      if (!Number.isNaN(v)) {
                        setBalanceWeight(v)
                        setManualBalance(true)
                      }
                    }}
                    className="h-10"
                  >
                    Aplicar
                  </Button>
                </div>
                {manualBalance && (
                  <Button
                    variant="outline"
                    className="mt-2 h-8"
                    onClick={() => setManualBalance(false)}
                  >
                    Restaurar auto
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Contenido Principal - Lado Derecho */}
          <div className="flex-1 p-6">{content}</div>
        </div>
      </div>
    )
  }

  // Pantalla principal
  if (currentScreen === "home") {
    return renderWithBalance(
      <div className="max-w-2xl mx-auto h-full flex flex-col justify-center">
        <div className="text-center mb-12">
          <h1 className="text-5xl font-bold text-foreground mb-4">Sistema de Inventario</h1>
          <p className="text-xl text-muted-foreground">Selecciona una opción para continuar</p>
          {isApiConfigured() && !authToken && (
            <div className="mt-4 text-red-600">No has iniciado sesión</div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-8">
          {isApiConfigured() && !authToken && (
            <Button
              onClick={() => setCurrentScreen("login")}
              className="h-16 text-xl bg-blue-600 hover:bg-blue-700 text-white"
            >
              Iniciar Sesión
            </Button>
          )}
          <Button
            onClick={() => setCurrentScreen("inventory-scan")}
            className="h-32 text-3xl bg-green-600 hover:bg-green-700 text-white"
            size="lg"
          >
            <Package className="mr-4 h-12 w-12" />
            ENTRADA DE INVENTARIO
          </Button>

          <Button
            onClick={() => {
              if (isApiConfigured() && !authToken) return setCurrentScreen("login")
              setMovementType("salida")
              setCurrentScreen("movement-select")
            }}
            className="h-32 text-3xl bg-amber-600 hover:bg-amber-700 text-white"
            size="lg"
          >
            <Package className="mr-4 h-12 w-12" />
            SALIDA DE INVENTARIO
          </Button>

          <Button
            onClick={() => {
              if (isApiConfigured() && !authToken) return setCurrentScreen("login")
              setMovementType("desecho")
              setCurrentScreen("movement-select")
            }}
            className="h-32 text-3xl bg-red-600 hover:bg-red-700 text-white"
            size="lg"
          >
            <Trash2 className="mr-4 h-12 w-12" />
            DESECHO
          </Button>
        </div>
      </div>,
    )
  }

  // Salida de inventario - selección de categoría
  if (currentScreen === "inventory-out") {
    return renderWithBalance(
      <div className="max-w-2xl mx-auto h-full flex flex-col justify-center">
        <Button onClick={() => setCurrentScreen("home")} variant="ghost" className="mb-6 text-lg">
          <ArrowLeft className="mr-2 h-6 w-6" />
          Volver
        </Button>

        <div className="mb-8">
          <h2 className="text-3xl font-bold text-foreground mb-4">Seleccionar Categoría</h2>
          <p className="text-xl text-muted-foreground">Elige la categoría para la salida</p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {CATEGORIAS_DESECHO.map((category) => (
            <Card
              key={category}
              className="cursor-pointer hover:bg-amber-50 hover:border-amber-300 transition-all border-2"
              onClick={() => {
                setSelectedCategory(category)
                setCurrentScreen("inventory-out-quantity")
              }}
            >
              <CardContent className="p-6 text-center">
                <p className="text-lg font-medium text-amber-700">{category}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>,
    )
  }

  // Salida de inventario - cantidad y operador
  if (currentScreen === "inventory-out-quantity") {
    return renderWithBalance(
      <div className="max-w-xl mx-auto h-full flex flex-col justify-center">
        <Button onClick={() => setCurrentScreen("inventory-out")} variant="ghost" className="mb-6 text-lg">
          <ArrowLeft className="mr-2 h-6 w-6" />
          Volver
        </Button>

        <Card className="border-2">
          <CardHeader>
            <CardTitle className="text-2xl">Salida de Inventario</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <Label className="text-lg text-muted-foreground">Categoría Seleccionada</Label>
              <p className="text-xl font-bold text-amber-700">{selectedCategory}</p>
            </div>

            <div>
              <Label className="text-lg">Cantidad (kg)</Label>
              <Input
                value={outputQuantity}
                onChange={(e) => setOutputQuantity(e.target.value)}
                placeholder="Ingrese la cantidad"
                inputMode="decimal"
                className="w-full h-14 text-xl"
              />
            </div>

            <div>
              <Label className="text-lg">Código de Operador</Label>
              <Input
                value={operatorCode}
                onChange={(e) => setOperatorCode(e.target.value)}
                placeholder="Ingrese su código"
                inputMode="numeric"
                className="w-full h-14 text-xl"
              />
            </div>

            <Button
              onClick={handleInventoryOutput}
              className="w-full h-16 text-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60"
              disabled={!selectedCategory || !outputQuantity || !operatorCode || isSaving}
            >
              <Check className="mr-3 h-6 w-6" />
              {isSaving ? "Guardando..." : "Guardar Salida"}
            </Button>
            {validationError && (
              <div className="text-red-600 text-base mt-2">{validationError}</div>
            )}
          </CardContent>
        </Card>
      </div>,
    )
  }

  // (bloques de Salida de inventario se renderizan más abajo)

  // Pantalla de escaneo para inventario
  if (currentScreen === "inventory-scan") {
    return renderWithBalance(
      <div className="max-w-xl mx-auto h-full flex flex-col justify-center">
        <Button onClick={resetApp} variant="ghost" className="mb-8 text-lg">
          <ArrowLeft className="mr-2 h-6 w-6" />
          Volver al Menú
        </Button>

        <Card className="border-2">
          <CardHeader>
            <CardTitle className="flex items-center text-2xl">
              <Scan className="mr-3 h-8 w-8 text-green-600" />
              Escanear Código - Inventario
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <Label htmlFor="code" className="text-lg">
                Código del producto
              </Label>
              <Input
                id="code"
                placeholder="Escanea o ingresa el código"
                value={scannedCode}
                onChange={(e) => {
                  setScannedCode(e.target.value)
                  if (scanError) setScanError("")
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    handleScan(scannedCode)
                  }
                }}
                className="text-xl h-14"
              />
            </div>

            <Button
              onClick={() => handleScan(scannedCode)}
              className="w-full h-16 text-xl bg-green-600 hover:bg-green-700"
              disabled={!scannedCode.trim()}
            >
              Buscar Producto
            </Button>
            {scanError && (
              <div className="text-red-600 text-base mt-2">{scanError}</div>
            )}
          </CardContent>
        </Card>
      </div>,
    )
  }

  if (currentScreen === "inventory-details" && selectedProduct) {
    return renderWithBalance(
      <div className="max-w-2xl mx-auto h-full flex flex-col justify-center">
        <Button onClick={() => setCurrentScreen("inventory-scan")} variant="ghost" className="mb-6 text-lg">
          <ArrowLeft className="mr-2 h-6 w-6" />
          Volver
        </Button>

        <Card className="border-2">
          <CardHeader>
            <CardTitle className="text-2xl">Detalles del Registro - {selectedProduct.codigo}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-6">
              <div>
                <Label className="text-sm text-muted-foreground">Tipo</Label>
                <p className="text-lg font-medium">{selectedProduct.tipo}</p>
              </div>
              <div>
                <Label className="text-sm text-muted-foreground">Contenido</Label>
                <p className="text-lg font-medium">{selectedProduct.contenido}</p>
              </div>
              <div>
                <Label className="text-sm text-muted-foreground">Peso Original</Label>
                <p className="text-lg font-medium">{Number(selectedProduct.pesoOriginal).toFixed(2)} kg</p>
              </div>
              <div>
                <Label className="text-sm text-muted-foreground">Línea</Label>
                <p className="text-lg font-medium">{selectedProduct.linea}</p>
              </div>
              <div>
                <Label className="text-sm text-muted-foreground">Operador Original</Label>
                <p className="text-lg font-medium">{selectedProduct.operadorOriginal}</p>
              </div>
              <div>
                <Label className="text-sm text-muted-foreground">Fecha Original</Label>
                <p className="text-lg font-medium">{selectedProduct.fechaOriginal}</p>
              </div>
            </div>

            <div>
              <Label className="text-sm text-muted-foreground">Turno</Label>
              <p className="text-lg font-medium">{selectedProduct.turno}</p>
            </div>

            <Button onClick={handleValidation} className="w-full h-16 text-xl bg-green-600 hover:bg-green-700">
              <Check className="mr-3 h-6 w-6" />
              Validar Inventario
            </Button>
          </CardContent>
        </Card>
      </div>,
    )
  }

  // Pantalla de opciones de desecho (solo manual)
  if (currentScreen === "waste-options") {
    return renderWithBalance(
      <div className="max-w-xl mx-auto h-full flex flex-col justify-center">
        <Button onClick={resetApp} variant="ghost" className="mb-8 text-lg">
          <ArrowLeft className="mr-2 h-6 w-6" />
          Volver al Menú
        </Button>

        <div className="text-center mb-8">
          <h2 className="text-3xl font-bold text-foreground mb-4">Gestión de Desecho</h2>
          <p className="text-xl text-muted-foreground">Selecciona la opción para registrar desecho</p>
        </div>

        <div className="space-y-6">
          <Button
            onClick={() => setCurrentScreen("waste-manual")}
            className="w-full h-20 text-2xl bg-orange-600 hover:bg-orange-700 text-white"
          >
            <Search className="mr-4 h-8 w-8" />
            Registrar Desecho Manual
          </Button>
        </div>
      </div>,
    )
  }

  // Pantalla de escaneo para desecho
  if (currentScreen === "waste-scan") {
    return renderWithBalance(
      <div className="max-w-xl mx-auto h-full flex flex-col justify-center">
        <Button onClick={() => setCurrentScreen("waste-options")} variant="ghost" className="mb-8 text-lg">
          <ArrowLeft className="mr-2 h-6 w-6" />
          Volver
        </Button>

        <Card className="border-2">
          <CardHeader>
            <CardTitle className="flex items-center text-2xl">
              <Scan className="mr-3 h-8 w-8 text-red-600" />
              Escanear para Desecho
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <Label htmlFor="waste-code" className="text-lg">
                Código del producto
              </Label>
              <Input
                id="waste-code"
                placeholder="Escanea o ingresa el código"
                value={scannedCode}
                onChange={(e) => {
                  setScannedCode(e.target.value)
                  if (scanError) setScanError("")
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    handleScan(scannedCode)
                  }
                }}
                className="text-xl h-14"
              />
            </div>

            <Button
              onClick={() => handleScan(scannedCode)}
              className="w-full h-16 text-xl bg-red-600 hover:bg-red-700"
              disabled={!scannedCode.trim()}
            >
              Buscar Producto
            </Button>
            {scanError && (
              <div className="text-red-600 text-base mt-2">{scanError}</div>
            )}
          </CardContent>
        </Card>
      </div>,
    )
  }

  if (currentScreen === "waste-manual") {
    return renderWithBalance(
      <div className="max-w-2xl mx-auto h-full flex flex-col justify-center">
        <Button onClick={() => setCurrentScreen("home")} variant="ghost" className="mb-6 text-lg">
          <ArrowLeft className="mr-2 h-6 w-6" />
          Volver
        </Button>

        <div className="mb-8">
          <h2 className="text-3xl font-bold text-foreground mb-4">Seleccionar Categoría</h2>
          <p className="text-xl text-muted-foreground">Elige la categoría del producto para desecho</p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {CATEGORIAS_DESECHO.map((category) => (
            <Card
              key={category}
              className="cursor-pointer hover:bg-red-50 hover:border-red-300 transition-all border-2"
              onClick={() => handleManualCategorySelect(category)}
            >
              <CardContent className="p-6 text-center">
                <p className="text-lg font-medium text-red-700">{category}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>,
    )
  }

  if (currentScreen === "waste-quantity" && isManualFlow) {
    return renderWithBalance(
      <div className="max-w-xl mx-auto h-full flex flex-col justify-center">
        <Button onClick={() => setCurrentScreen("waste-manual")} variant="ghost" className="mb-6 text-lg">
          <ArrowLeft className="mr-2 h-6 w-6" />
          Volver
        </Button>

        <Card className="border-2">
          <CardHeader>
            <CardTitle className="text-2xl">Validación de Desecho Manual</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <Label className="text-lg text-muted-foreground">Categoría Seleccionada</Label>
              <p className="text-xl font-bold text-red-600">{selectedCategory}</p>
            </div>

            

            <div>
              <Label className="text-lg">Peso en balanza (kg)</Label>
              <div className={`w-full h-16 text-2xl flex items-center px-4 border-2 rounded-md bg-red-50 border-red-400 font-semibold`}>
                {balanceWeight.toFixed(2)} kg
              </div>
            </div>

              {/* Se solicitará código al guardar */}

            <Button
              onClick={handleValidation}
              className="w-full h-16 text-xl bg-red-600 hover:bg-red-700 disabled:opacity-60"
              disabled={!operatorCode || isSaving}
            >
              <Check className="mr-3 h-6 w-6" />
              {isSaving ? "Guardando..." : "Guardar Validación"}
            </Button>
            {validationError && (
              <div className="text-red-600 text-base mt-2">{validationError}</div>
            )}
          </CardContent>
        </Card>
      </div>,
    )
  }

  if (currentScreen === "waste-details" && selectedProduct && !isManualFlow) {
    const weightDiff = Math.abs(balanceWeight - selectedProduct.pesoOriginal)
    const isWeightValid = weightDiff <= WEIGHT_TOLERANCE_KG && balanceWeight > 0
    const isReadyToSave = Boolean(isWeightValid)

    return renderWithBalance(
      <div className="max-w-2xl mx-auto h-full flex flex-col justify-center">
        <Button onClick={() => setCurrentScreen("waste-scan")} variant="ghost" className="mb-6 text-lg">
          <ArrowLeft className="mr-2 h-6 w-6" />
          Volver
        </Button>

        <Card className="border-2">
          <CardHeader>
            <CardTitle className="text-2xl">Detalles del Registro - {selectedProduct.codigo}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-6">
              <div>
                <Label className="text-sm text-muted-foreground">Tipo</Label>
                <p className="text-lg font-medium">{selectedProduct.tipo}</p>
              </div>
              <div>
                <Label className="text-sm text-muted-foreground">Contenido</Label>
                <p className="text-lg font-medium">{selectedProduct.contenido}</p>
              </div>
              <div>
                <Label className="text-sm text-muted-foreground">Peso Original</Label>
                <p className="text-lg font-medium">{Number(selectedProduct.pesoOriginal).toFixed(2)} kg</p>
              </div>
              <div>
                <Label className="text-sm text-muted-foreground">Línea</Label>
                <p className="text-lg font-medium">{selectedProduct.linea}</p>
              </div>
              <div>
                <Label className="text-sm text-muted-foreground">Operador Original</Label>
                <p className="text-lg font-medium">{selectedProduct.operadorOriginal}</p>
              </div>
              <div>
                <Label className="text-sm text-muted-foreground">Fecha Original</Label>
                <p className="text-lg font-medium">{selectedProduct.fechaOriginal}</p>
              </div>
            </div>

            <div>
              <Label className="text-sm text-muted-foreground">Turno</Label>
              <p className="text-lg font-medium">{selectedProduct.turno}</p>
            </div>

            <div className="flex items-center space-x-2 p-4 bg-red-50 rounded-lg">
              <input
                type="checkbox"
                id="force-waste"
                checked={forceWaste}
                onChange={(e) => setForceWaste(e.target.checked)}
                className="h-5 w-5"
              />
              <label htmlFor="force-waste" className="text-lg text-red-700 font-medium">
                Forzar salida a Decomiso
              </label>
            </div>

              <div>
              <Label className="text-lg">Peso en Balanza (kg)</Label>
              <div className={`w-full h-14 text-xl flex items-center px-4 border-2 rounded-md ${
                isWeightValid ? "border-green-500 bg-green-50" : "border-red-400 bg-red-50"
              }`}>
                <div className="flex-1 font-semibold">{balanceWeight.toFixed(2)} kg</div>
                <div className="text-sm text-muted-foreground">
                  Dif: {weightDiff.toFixed(2)} kg (±{WEIGHT_TOLERANCE_KG.toFixed(2)} kg)
                </div>
              </div>
              </div>

              <div>
              <Label className="text-lg">Código de Operador (Validación)</Label>
              <Input
                value={operatorCode}
                onChange={(e) => setOperatorCode(e.target.value)}
                placeholder="Ingrese su código"
                inputMode="numeric"
                className="w-full h-14 text-xl"
              />
              </div>

              <div className="p-4 rounded-md border bg-white">
                <p className="font-medium mb-2">Chequeo de Validación</p>
                <ul className="space-y-1 text-sm">
                  <li className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${selectedProduct ? "bg-green-500" : "bg-slate-300"}`} />
                    Datos del ID visibles
                  </li>
                  <li className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${isWeightValid ? "bg-green-500" : "bg-red-500"}`} />
                    Peso en balanza dentro de tolerancia
                  </li>
                  <li className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${operatorCode ? "bg-green-500" : "bg-slate-300"}`} />
                    Operador ingresado
                  </li>
                </ul>
              </div>

            <div className="flex gap-4">
              <Button onClick={() => setCurrentScreen("waste-scan")} variant="outline" className="flex-1 h-14 text-lg">
                Cancelar
              </Button>
              <Button
                onClick={handleValidation}
                className="flex-1 h-14 text-xl bg-red-600 hover:bg-red-700 disabled:opacity-60"
                disabled={!isReadyToSave || isSaving}
              >
                <Check className="mr-2 h-6 w-6" />
                {isSaving ? "Guardando..." : "Guardar Validación"}
              </Button>
            </div>
            {validationError && (
              <div className="text-red-600 text-base mt-2">{validationError}</div>
            )}
          </CardContent>
        </Card>
      </div>,
    )
  }

  if (currentScreen === "numeric-keypad") {
    const keypadButtons = [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], ["clear", "0", "delete"], ["confirm"]]

    return renderWithBalance(
      <div className="max-w-lg mx-auto h-full flex flex-col justify-center">
        <div className="text-center mb-6">
          <h2 className="text-2xl font-bold mb-4">
            {keypadTarget === "operator"
              ? "Código de Operador"
              : keypadTarget === "outQty"
                ? "Cantidad a Retirar"
                : "Peso de Validación"}
          </h2>
          <div className="bg-black text-green-400 p-4 rounded-lg font-mono text-2xl">{keypadValue || "0"}</div>
        </div>

        <div className="space-y-3">
          {keypadButtons.map((row, rowIndex) => (
            <div key={rowIndex} className="flex gap-3 justify-center">
              {row.map((key) => (
                <Button
                  key={key}
                  onClick={() => handleKeypadInput(key)}
                  className={`h-16 text-xl font-bold ${
                    key === "confirm"
                      ? "w-full bg-green-600 hover:bg-green-700"
                      : key === "clear"
                        ? "w-20 bg-red-600 hover:bg-red-700"
                        : key === "delete"
                          ? "w-20 bg-orange-600 hover:bg-orange-700"
                          : "w-20 bg-blue-600 hover:bg-blue-700"
                  }`}
                >
                  {key === "delete" ? "⌫" : key === "clear" ? "C" : key === "confirm" ? "Confirmar" : key}
                </Button>
              ))}
            </div>
          ))}
        </div>
      </div>,
    )
  }

  if (currentScreen === "success") {
    return renderWithBalance(
      <div className="max-w-xl mx-auto h-full flex flex-col justify-center items-center text-center">
        <CheckCircle className="h-32 w-32 text-green-500 mb-8" />
        <h2 className="text-4xl font-bold text-green-600 mb-4">¡Validación Exitosa!</h2>
        <p className="text-xl text-muted-foreground mb-8">El registro ha sido validado correctamente</p>
        <div className="text-lg text-muted-foreground">Regresando al menú principal...</div>
      </div>,
    )
  }

  // Pantalla de login
  if (currentScreen === "login") {
    return renderWithBalance(
      <div className="max-w-md mx-auto h-full flex flex-col justify-center">
        <Button onClick={() => setCurrentScreen("home")} variant="ghost" className="mb-6 text-lg">
          <ArrowLeft className="mr-2 h-6 w-6" />
          Volver
        </Button>
        <Card className="border-2">
          <CardHeader>
            <CardTitle className="text-2xl">Iniciar Sesión</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="text-lg">Usuario</Label>
              <Input
                value={scannedCode}
                onChange={(e) => setScannedCode(e.target.value)}
                placeholder="usuario"
                className="h-12 text-lg"
              />
            </div>
            <div>
              <Label className="text-lg">Contraseña</Label>
              <Input
                type="password"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="contraseña"
                className="h-12 text-lg"
              />
            </div>
            <div className="flex gap-4">
              <Button
                onClick={async () => {
                  setValidationError("")
                  try {
                    setIsSaving(true)
                const t = await login({ username: scannedCode, password: quantity })
                setAuthToken(t)
                try { if (typeof window !== "undefined") window.localStorage.setItem("auth_user", scannedCode) } catch {}
                setAuthUser(scannedCode)
                setCurrentScreen("home")
                  } catch (e: any) {
                    const msg = e?.message || "No se pudo iniciar sesión"
                    setValidationError(msg)
                  } finally {
                    setIsSaving(false)
                  }
                }}
                className="flex-1 h-12 text-lg bg-blue-600 hover:bg-blue-700"
                disabled={isSaving}
              >
                {isSaving ? "Ingresando..." : "Ingresar"}
              </Button>
              <Button
                onClick={() => {
                  logout()
                  setAuthToken(null)
                  setValidationError("")
                  setScannedCode("")
                  setQuantity("")
                }}
                variant="outline"
                className="h-12 text-lg"
              >
                Cerrar sesión
              </Button>
            </div>
            {validationError && <div className="text-red-600 text-base mt-2">{validationError}</div>}
          </CardContent>
        </Card>
      </div>,
    )
  }

  return null
}
