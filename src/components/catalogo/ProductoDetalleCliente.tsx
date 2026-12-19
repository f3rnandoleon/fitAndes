"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { FaWhatsapp } from "react-icons/fa";
import { FiArrowLeft, FiCheck, FiMaximize2, FiTag, FiX } from "react-icons/fi";
import { useReservationCart } from "@/components/providers/ReservationCartProvider";
import { Button } from "@/components/ui/Button";
import { formatPrice } from "@/lib/format";
import { getWhatsAppLink } from "@/lib/constants";
import {
  buildComboSearchParams,
  formatColorLabel,
  getAvailableColorsForSize,
  getColorKey,
  getComboDisplayImages,
  getCompatibleComboColors,
  type CatalogComboMode,
  type ComboColorMode,
  type ComboColorOption,
} from "@/lib/catalogo-combos";
import { imagenesDeProducto, imagenesDeVariante } from "@/lib/catalogo-imagenes";
import { getProductColorValue, isLightProductColor } from "@/lib/product-colors";
import {
  catalogVariantHasSale,
  filterCatalogAvailableVariants,
  getCatalogVariantAvailableStock,
  getCatalogVariantDiscountPercent,
  getCatalogVariantId,
  getCatalogVariantListPrice,
  getCatalogVariantPrice,
  type CatalogProduct,
  type CatalogVariant,
} from "@/types/catalogo";
import {
  formatPromotionBadgeLabel,
  formatPromotionBenefitDescription,
  formatPromotionConditionsHint,
  formatPromotionValidityLabel,
  type PricingSummary,
  type PublicPromotion,
} from "@/types/promociones";

interface Props {
  producto: CatalogProduct;
  colores: string[];
  tallas: string[];
  promociones?: PublicPromotion[];
  colorInicial?: string;
  tallaInicial?: string;
  comboMode?: CatalogComboMode | null;
  comboSizes?: string[];
  comboColorMode?: ComboColorMode;
}

interface ComboSlotSelection {
  talla: string;
  variant: CatalogVariant | null;
}

function getSlotVariantKey(variant: CatalogVariant): string {
  return (
    getCatalogVariantId(variant) ??
    `${variant.color}::${variant.colorSecundario ?? ""}::${variant.talla}`
  );
}

function findVariantForSlot(
  variants: CatalogVariant[],
  size: string,
  color?: string | null,
  colorSecundario?: string | null,
): CatalogVariant | null {
  const normalizedSize = size.trim().toLowerCase();
  if (color) {
    const exact = variants.find(
      (v) =>
        v.talla.trim().toLowerCase() === normalizedSize &&
        v.color === color &&
        (colorSecundario === undefined || (v.colorSecundario ?? null) === (colorSecundario ?? null)),
    );
    return exact ?? null;
  }
  return variants.find((v) => v.talla.trim().toLowerCase() === normalizedSize) ?? null;
}

function buildInitialComboSlots(
  variants: CatalogVariant[],
  comboSizes: string[],
  compatibleColors: ComboColorOption[],
  comboColorMode: ComboColorMode,
  colorInicial?: string,
): ComboSlotSelection[] {
  const defaultComboColor =
    (colorInicial ? compatibleColors.find((c) => c.color === colorInicial) : undefined) ??
    compatibleColors[0];

  if (defaultComboColor) {
    return comboSizes.map((size) => ({
      talla: size,
      variant: findVariantForSlot(
        variants,
        size,
        defaultComboColor.color,
        defaultComboColor.colorSecundario,
      ),
    }));
  }

  if (comboColorMode === "mismo") {
    return comboSizes.map((size) => ({ talla: size, variant: null }));
  }

  const usedByKey = new Map<string, number>();
  return comboSizes.map((size) => {
    const normalizedSize = size.trim().toLowerCase();
    const sizeVariants = variants.filter((v) => v.talla.trim().toLowerCase() === normalizedSize);
    const hasRemainingStock = (v: CatalogVariant) =>
      getCatalogVariantAvailableStock(v) - (usedByKey.get(getSlotVariantKey(v)) ?? 0) > 0;

    const chosen =
      (colorInicial
        ? sizeVariants.find((v) => v.color === colorInicial && hasRemainingStock(v))
        : undefined) ??
      sizeVariants.find(hasRemainingStock) ??
      sizeVariants[0] ??
      null;

    if (chosen) {
      const key = getSlotVariantKey(chosen);
      usedByKey.set(key, (usedByKey.get(key) ?? 0) + 1);
    }

    return { talla: size, variant: chosen };
  });
}


export default function ProductoDetalleCliente({
  producto,
  promociones = [],
  colorInicial,
  tallaInicial,
  comboMode = null,
  comboSizes = [],
  comboColorMode = "mismo",
}: Props) {
  const { addItem } = useReservationCart();
  const productoDisponible = filterCatalogAvailableVariants(producto);
  const variantesDisponibles = productoDisponible.variantes;
  const isComboFlow = (comboMode === "pareja" || comboMode === "familiar") && comboSizes.length > 0;

  const compatibleComboColors = useMemo(
    () => (isComboFlow ? getCompatibleComboColors(productoDisponible, comboSizes) : []),
    [isComboFlow, productoDisponible, comboSizes],
  );

  const [comboSlots, setComboSlots] = useState<ComboSlotSelection[]>(() => {
    if (!isComboFlow) return [];
    return buildInitialComboSlots(
      variantesDisponibles,
      comboSizes,
      compatibleComboColors,
      comboColorMode,
      colorInicial,
    );
  });

  const primeraVariante =
    (isComboFlow ? comboSlots.find((slot) => slot.variant)?.variant : null) ??
    ((colorInicial || tallaInicial)
      ? (variantesDisponibles.find((v) =>
        (!colorInicial || v.color === colorInicial) &&
        (!tallaInicial || v.talla === tallaInicial)
      ) ?? variantesDisponibles[0])
      : variantesDisponibles[0] ??
      producto.variantes.find((variante) => getCatalogVariantAvailableStock(variante) > 0) ??
      producto.variantes[0] ??
      null);
  const [varianteSeleccionada, setVarianteSeleccionada] = useState<CatalogVariant | null>(primeraVariante);
  const [tabActiva, setTabActiva] = useState<"descripcion" | "medidas" | "politicas">("descripcion");
  const [mensaje, setMensaje] = useState("");
  const [mostrarExito, setMostrarExito] = useState(false);
  const [addedComboSummary, setAddedComboSummary] = useState<string>("");
  const [comboPricing, setComboPricing] = useState<PricingSummary | null>(null);
  const [indiceImagenActual, setIndiceImagenActual] = useState(0);
  const [cantidad, setCantidad] = useState(1);
  const [urlActual, setUrlActual] = useState("");
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const tabsRef = useRef<HTMLDivElement | null>(null);

  const tallasDisponibles = Array.from(
    new Set(variantesDisponibles.map((v) => v.talla))
  ) as string[];

  const tallaSeleccionada =
    varianteSeleccionada?.talla ??
    primeraVariante?.talla ??
    tallasDisponibles[0] ??
    "";

  const variantesDeLaTalla = variantesDisponibles.filter(
    (variante) => variante.talla === tallaSeleccionada,
  );

  const coloresDisponibles = Array.from(
    new Map(
      variantesDeLaTalla.map((v) => [
        `${v.color}-${v.colorSecundario || ""}`,
        { color: v.color, colorSecundario: v.colorSecundario },
      ]),
    ).values(),
  );

  const colorSeleccionado = varianteSeleccionada?.color ?? primeraVariante?.color ?? "";
  const colorSecundarioSeleccionado = varianteSeleccionada?.colorSecundario ?? primeraVariante?.colorSecundario;

  const imagenes = imagenesDeVariante(varianteSeleccionada);
  const imagenesActivas = useMemo(() => {
    if (imagenes.length > 0) return imagenes;
    if (isComboFlow) {
      const slotImages = comboSlots.flatMap((slot) => imagenesDeVariante(slot.variant));
      if (slotImages.length > 0) return Array.from(new Set(slotImages));
      const comboFallback = getComboDisplayImages(productoDisponible, comboSizes, comboColorMode);
      if (comboFallback.length > 0) return comboFallback;
      return imagenesDeProducto({ ...producto, variantes: [] });
    }
    return imagenesDeProducto(producto);
  }, [imagenes, isComboFlow, comboSlots, productoDisponible, comboSizes, comboColorMode, producto]);
  const stockActual = varianteSeleccionada ? getCatalogVariantAvailableStock(varianteSeleccionada) : 0;
  const descripcionActual =
    varianteSeleccionada?.descripcion?.trim() ??
    producto.variantes.find((variante) => variante.descripcion?.trim())?.descripcion?.trim() ??
    "";
  const precioActual = getCatalogVariantPrice(producto, varianteSeleccionada);
  const precioAnterior = getCatalogVariantListPrice(producto, varianteSeleccionada);
  const tieneRebaja = catalogVariantHasSale(producto, varianteSeleccionada);
  const descuento = getCatalogVariantDiscountPercent(producto, varianteSeleccionada);
  const ahorroBOB = precioAnterior && precioAnterior > precioActual ? Number((precioAnterior - precioActual).toFixed(2)) : 0;
  const tienePrecioDiferenciado =
    Boolean(varianteSeleccionada?.precioVenta && varianteSeleccionada.precioVenta !== producto.precioVenta);
  const imagenPrincipal = imagenesActivas[indiceImagenActual] ?? null;
  const imagenesActivasKey = imagenesActivas.join("|");
  const colorWhatsapp = varianteSeleccionada
    ? `${varianteSeleccionada.color}${varianteSeleccionada.colorSecundario ? ` / ${varianteSeleccionada.colorSecundario}` : ""}`
    : "-";
  const tallaWhatsapp = varianteSeleccionada?.talla ?? "-";
  const detalleWhatsapp = `${producto.nombre} - ${producto.modelo} - ${colorWhatsapp} - ${tallaWhatsapp} (${formatPrice(precioActual)})`;
  const mensajeWhatsapp = `Hola me interesa el producto: ${detalleWhatsapp} ${urlActual}`;
  const whatsappUrl = getWhatsAppLink(mensajeWhatsapp);


  useEffect(() => {
    setUrlActual(window.location.href);
  }, []);

  useEffect(() => {
    setIndiceImagenActual(0);
  }, [imagenesActivasKey]);

  useEffect(() => {
    const cantidadMaxima = Math.max(1, stockActual);
    setCantidad((actual) => Math.min(actual, cantidadMaxima));
  }, [stockActual]);

  useEffect(() => {
    if (mensaje) {
      const timer = setTimeout(() => setMensaje(""), 4000);
      return () => clearTimeout(timer);
    }
  }, [mensaje]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const total = imagenesActivas.length;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setLightboxOpen(false);
      } else if (total > 1 && event.key === "ArrowLeft") {
        setIndiceImagenActual((actual) => (actual - 1 + total) % total);
      } else if (total > 1 && event.key === "ArrowRight") {
        setIndiceImagenActual((actual) => (actual + 1) % total);
      }
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxOpen, imagenesActivas.length]);

  const comboValidation = useMemo(() => {
    if (!isComboFlow) {
      return { valid: true, error: null as string | null, subtotal: 0 };
    }

    const usage = new Map<string, { count: number; variant: CatalogVariant }>();
    let subtotal = 0;

    for (const slot of comboSlots) {
      if (!slot.variant) {
        return {
          valid: false,
          error: `No hay stock disponible para la talla ${slot.talla}.`,
          subtotal: 0,
        };
      }
      const key = getSlotVariantKey(slot.variant);
      const existing = usage.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        usage.set(key, { count: 1, variant: slot.variant });
      }
      subtotal += getCatalogVariantPrice(producto, slot.variant);
    }

    for (const { count, variant } of usage.values()) {
      const available = getCatalogVariantAvailableStock(variant);
      if (count > available) {
        return {
          valid: false,
          error: `Solo quedan ${available} unidad${available !== 1 ? "es" : ""} en talla ${variant.talla} color ${formatColorLabel(variant.color, variant.colorSecundario)}. Elige otro color para una de las prendas.`,
          subtotal,
        };
      }
    }

    return { valid: true, error: null as string | null, subtotal };
  }, [isComboFlow, comboSlots, producto]);

  const comboTotalFinal = comboPricing?.totalFinal ?? comboValidation.subtotal;
  const comboDescuentoTotal = comboPricing
    ? Number(((comboPricing.descuentoCatalogo ?? 0) + (comboPricing.descuentoPromociones ?? 0)).toFixed(2))
    : 0;
  const backToCatalogHref = useMemo(() => {
    const params = buildComboSearchParams({
      modo: comboMode,
      tallas: comboSizes,
      colorCombo: comboColorMode,
    });
    const qs = params.toString();
    return qs ? `/catalogo?${qs}` : "/catalogo?modo=completo";
  }, [comboMode, comboSizes, comboColorMode]);

  useEffect(() => {
    if (!isComboFlow || !comboValidation.valid) {
      setComboPricing(null);
      return;
    }

    const grouped = new Map<
      string,
      { productoId: string; varianteId?: string; color: string; talla: string; cantidad: number }
    >();

    for (const slot of comboSlots) {
      if (!slot.variant) continue;
      const vId = getCatalogVariantId(slot.variant) ?? undefined;
      const key = vId ?? `${slot.variant.color}::${slot.variant.talla}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.cantidad += 1;
      } else {
        grouped.set(key, {
          productoId: producto._id,
          varianteId: vId,
          color: slot.variant.color,
          talla: slot.variant.talla,
          cantidad: 1,
        });
      }
    }

    const items = Array.from(grouped.values());
    if (items.length === 0) return;

    const controller = new AbortController();
    fetch("/api/promociones/evaluar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
      signal: controller.signal,
    })
      .then(async (res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.ok && data.resumenPrecios) {
          setComboPricing(data.resumenPrecios as PricingSummary);
        }
      })
      .catch(() => {
        // Silencioso si se aborta o falla el preview
      });

    return () => controller.abort();
  }, [isComboFlow, comboValidation.valid, comboSlots, producto._id]);

  function openSizeGuide() {
    setTabActiva("medidas");
    tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function seleccionarColorSlot(slotIndex: number, color: string, colorSecundario?: string | null) {
    const slot = comboSlots[slotIndex];
    if (!slot) return;
    const siguiente = findVariantForSlot(variantesDisponibles, slot.talla, color, colorSecundario);
    if (!siguiente) return;

    setComboSlots((prev) =>
      prev.map((item, idx) => (idx === slotIndex ? { ...item, variant: siguiente } : item)),
    );
    setVarianteSeleccionada(siguiente);
    setMensaje("");
  }

  function aplicarMismoColorCombo(color: string, colorSecundario?: string | null) {
    const nextSlots = comboSlots.map((slot) => ({
      ...slot,
      variant: findVariantForSlot(variantesDisponibles, slot.talla, color, colorSecundario),
    }));
    setComboSlots(nextSlots);
    const firstVariant = nextSlots.find((s) => s.variant)?.variant ?? null;
    if (firstVariant) setVarianteSeleccionada(firstVariant);
    setMensaje("");
  }

  function reservarCombo() {
    if (!comboValidation.valid) {
      setMensaje(comboValidation.error ?? "Verifica la disponibilidad de las tallas del combo.");
      return;
    }

    for (const slot of comboSlots) {
      const variant = slot.variant;
      if (!variant) continue;
      const variantImages = imagenesDeVariante(variant);
      const imagen = variantImages[0] ?? imagenesDeProducto(producto)[0] ?? null;
      const variantId = getCatalogVariantId(variant);
      const variantKey = variantId ?? `${variant.color}-${variant.talla}`;
      const id = `${producto._id ?? producto.sku ?? producto.nombre}-${variantKey}`;
      const slotPrice = getCatalogVariantPrice(producto, variant);
      const slotListPrice = getCatalogVariantListPrice(producto, variant);

      addItem({
        id,
        productoId: producto._id,
        variantId,
        nombre: producto.nombre,
        modelo: producto.modelo,
        imagen,
        color: variant.color,
        colorSecundario: variant.colorSecundario,
        talla: variant.talla,
        cantidad: 1,
        precio: slotPrice,
        precioLista: slotListPrice,
        stockDisponible: getCatalogVariantAvailableStock(variant),
      });
    }

    const detalle = comboSlots
      .filter((s) => s.variant)
      .map((s) => `${s.talla} (${formatColorLabel(s.variant!.color, s.variant!.colorSecundario)})`)
      .join(" + ");
    setAddedComboSummary(
      `${comboSlots.length} prendas · ${detalle} · ${formatPrice(comboTotalFinal)}`,
    );
    setMostrarExito(true);
  }

  function seleccionarColor(color: string, colorSecundario?: string | null) {
    const siguiente =
      variantesDisponibles.find(
        (variante) =>
          variante.color === color &&
          variante.colorSecundario === colorSecundario &&
          variante.talla === tallaSeleccionada,
      ) ?? null;

    setVarianteSeleccionada(siguiente);
    setMensaje("");
  }

  function seleccionarTalla(talla: string) {
    const siguiente =
      variantesDisponibles.find(
        (variante) =>
          variante.talla === talla &&
          variante.color === varianteSeleccionada?.color &&
          variante.colorSecundario === varianteSeleccionada?.colorSecundario,
      ) ??
      variantesDisponibles.find(
        (variante) => variante.talla === talla,
      ) ??
      null;

    setVarianteSeleccionada(siguiente);
    setMensaje("");
  }

  function reservarSeleccion() {
    if (!varianteSeleccionada || stockActual <= 0) {
      setMensaje("Selecciona una variante disponible para reservar.");
      return;
    }

    const imagen = imagenesActivas[0] ?? null;
    const variantId = getCatalogVariantId(varianteSeleccionada);
    const variantKey = variantId ?? `${varianteSeleccionada.color}-${varianteSeleccionada.talla}`;
    const id = `${producto._id ?? producto.sku ?? producto.nombre}-${variantKey}`;

    addItem({
      id,
      productoId: producto._id,
      variantId,
      nombre: producto.nombre,
      modelo: producto.modelo,
      imagen,
      color: varianteSeleccionada.color,
      colorSecundario: varianteSeleccionada.colorSecundario,
      talla: varianteSeleccionada.talla,
      cantidad,
      precio: precioActual,
      precioLista: precioAnterior,
      stockDisponible: stockActual,
    });

    setAddedComboSummary("");
    setMostrarExito(true);
  }

  function moverImagen(paso: number) {
    if (imagenesActivas.length <= 1) return;
    setIndiceImagenActual((actual) => (actual + paso + imagenesActivas.length) % imagenesActivas.length);
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)] xl:gap-10">
      <section className="rounded-[var(--radius-lg)] border bg-white p-3 sm:p-4 lg:sticky lg:top-24 lg:self-start border-border shadow-sm">
        <div className="grid gap-3 lg:grid-cols-[84px_minmax(0,1fr)]">
          {imagenesActivas.length > 1 ? (
            <div className="order-2 lg:order-1">
              <div className="flex gap-3 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
                {imagenesActivas.map((imagen, index) => {
                  const activa = index === indiceImagenActual;
                  return (
                    <button
                      key={`${imagen}-${index}`}
                      type="button"
                      onClick={() => setIndiceImagenActual(index)}
                      className="relative h-20 w-16 shrink-0 overflow-hidden rounded-[18px] border transition-all sm:h-24 sm:w-20 lg:h-24 lg:w-full"
                      style={{
                        borderColor: activa ? "#101010" : "#e3ddd4",
                        background: "#f7f3ed",
                      }}
                      aria-label={`Ver imagen ${index + 1} de ${producto.nombre}`}
                    >
                      <Image src={imagen} alt={`${producto.nombre} miniatura ${index + 1}`} fill sizes="80px" className="object-contain" />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className={`order-1 overflow-hidden rounded-[var(--radius-lg)] bg-background ${imagenesActivas.length <= 1 ? "lg:col-span-2" : "lg:order-2"}`}>
            <div className="relative aspect-[4/5] w-full group">
              {imagenPrincipal ? (
                <div className="relative h-full w-full">
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    aria-label="Ampliar imagen del producto"
                    className="relative block h-full w-full cursor-zoom-in focus:outline-none"
                  >
                    <Image
                      src={imagenPrincipal}
                      alt={producto.nombre}
                      fill
                      priority
                      sizes="(max-width: 1024px) 100vw, 520px"
                      className="object-contain object-center"
                    />
                    <span className="absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-border bg-white/90 px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-foreground shadow-xs backdrop-blur-xs opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      <FiMaximize2 className="h-3 w-3" aria-hidden="true" />
                      Ampliar
                    </span>
                  </button>

                  {imagenesActivas.length > 1 ? (
                    <>
                      <button
                        type="button"
                        aria-label="Imagen anterior"
                        onClick={() => moverImagen(-1)}
                        className="absolute left-3 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-border text-sm transition-opacity hover:opacity-85 bg-white/94 text-foreground"
                      >
                        {"\u2039"}
                      </button>
                      <button
                        type="button"
                        aria-label="Imagen siguiente"
                        onClick={() => moverImagen(1)}
                        className="absolute right-3 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-border text-sm transition-opacity hover:opacity-85 bg-white/94 text-foreground"
                      >
                        {"\u203A"}
                      </button>
                      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-white/80 px-3 py-2 backdrop-blur-sm">
                        {imagenesActivas.map((_, index) => (
                          <span
                            key={index}
                            className="h-2.5 w-2.5 rounded-full border transition-all duration-300"
                            style={{
                              background: index === indiceImagenActual ? "var(--accent)" : "transparent",
                              borderColor: index === indiceImagenActual ? "var(--accent)" : "var(--border)",
                            }}
                          />
                        ))}
                      </div>
                    </>
                  ) : null}
                </div>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2" style={{ color: "#968d82" }}>
                  <svg className="h-20 w-20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1}
                      d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                  <p className="text-sm">Sin imagen</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-5 sm:gap-6 rounded-[var(--radius-lg)] border bg-white px-4 py-5 sm:px-6 lg:px-7 lg:py-7 border-border shadow-sm">
        <div>
          <div className="flex flex-col gap-3 sm:gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.2em] sm:tracking-[0.22em] text-subtle break-words">
                {(producto.categoria ?? "Catalogo").toUpperCase()} {producto.nombre ? `· ${producto.nombre.toUpperCase()}` : ""}
              </p>
              <h1 className="mt-2.5 sm:mt-3 font-serif text-[1.9rem] font-normal leading-[1.05] sm:text-[2.7rem] text-foreground break-words">
                {producto.modelo}
              </h1>
            </div>

            <span
              className="inline-flex w-fit shrink-0 rounded-full border px-3.5 py-1.5 sm:px-4 sm:py-2 text-[10px] uppercase tracking-[0.16em] sm:tracking-[0.18em]"
              style={{
                color: stockActual > 0 ? "var(--success)" : "var(--danger)",
                borderColor: stockActual > 0 ? "rgba(22,91,51,0.22)" : "rgba(155,27,48,0.22)",
                background: stockActual > 0 ? "rgba(22,91,51,0.08)" : "rgba(155,27,48,0.08)",
              }}
            >
              {stockActual > 0 ? `${stockActual} unidades disponibles` : "Sin stock"}
            </span>
          </div>

          <div className="mt-5 sm:mt-6 space-y-2.5">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <p className={`font-serif text-[1.85rem] leading-none sm:text-[2.2rem] whitespace-nowrap ${tieneRebaja ? "text-danger" : "text-foreground"}`}>
                {formatPrice(precioActual)}
              </p>
              {precioAnterior ? (
                <p className="text-sm line-through text-subtle/75 whitespace-nowrap">
                  Antes {formatPrice(precioAnterior)}
                </p>
              ) : null}
            </div>
            {(descuento > 0 || (tienePrecioDiferenciado && varianteSeleccionada?.talla)) && (
              <div className="flex flex-wrap items-center gap-2">
                {descuento > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-danger/10 border border-danger/20 px-2.5 sm:px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] sm:tracking-[0.14em] text-danger">
                    -{descuento}%{ahorroBOB > 0 ? ` · Ahorras ${formatPrice(ahorroBOB)}` : ""}
                  </span>
                ) : null}
                {tienePrecioDiferenciado && varianteSeleccionada?.talla ? (
                  <span className="inline-flex rounded-full bg-surface border border-border px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] sm:tracking-[0.14em] text-muted font-medium">
                    Precio para talla {varianteSeleccionada.talla}
                  </span>
                ) : null}
              </div>
            )}
          </div>

          {promociones.length > 0 && (
            <div className="mt-4 space-y-2" aria-label="Promociones automáticas vigentes">
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {promociones.map((promo, idx) => (
                  <span
                    key={promo._id ?? promo.id ?? `${promo.nombre}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-700/25 bg-emerald-50 px-2.5 sm:px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] sm:tracking-[0.12em] text-emerald-900 max-w-full"
                  >
                    <FiTag className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{formatPromotionBadgeLabel(promo)}</span>
                  </span>
                ))}
              </div>
              <div className="rounded-[var(--radius-md)] border border-emerald-700/15 bg-emerald-50/55 p-3 sm:px-3.5 sm:py-2.5 space-y-2">
                {promociones.map((promo, idx) => {
                  const description = promo.descripcion?.trim() || formatPromotionBenefitDescription(promo);
                  const hint = formatPromotionConditionsHint(promo);
                  const validity = formatPromotionValidityLabel(promo);
                  const metaLine = [hint, validity].filter(Boolean).join(" · ");
                  return (
                    <div key={promo._id ?? promo.id ?? `detail-${idx}`} className="text-xs leading-relaxed text-emerald-950 break-words">
                      <span className="font-semibold">{promo.nombre}</span>
                      {description ? <span className="text-emerald-900/85"> — {description}</span> : null}
                      {metaLine ? <span className="block text-[11px] text-emerald-800/85 mt-0.5">{metaLine}</span> : null}
                    </div>
                  );
                })}
                <p className="text-[10px] uppercase tracking-[0.12em] sm:tracking-[0.14em] text-emerald-800/80 pt-0.5">
                  Se aplica automáticamente al finalizar tu compra
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Selectores de Talla y Color (Modo Combo vs Modo Normal) */}
        {isComboFlow ? (
          <div className="space-y-3.5">
            <div className="rounded-[var(--radius-md)] border border-accent/25 bg-accent/5 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                  {comboMode === "pareja" ? "Combo pareja" : "Combo familiar"} · {comboSizes.join(" + ")}
                </p>
                <Link
                  href={backToCatalogHref}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1 text-[10px] uppercase tracking-[0.12em] text-foreground hover:border-foreground transition-colors"
                >
                  <FiArrowLeft className="h-3 w-3" aria-hidden="true" />
                  Cambiar
                </Link>
              </div>

              {compatibleComboColors.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-accent/15">
                  <span className="text-[10px] uppercase tracking-[0.14em] text-subtle">
                    Mismo color:
                  </span>
                  {compatibleComboColors.map((opt) => {
                    const allMatch = comboSlots.every(
                      (s) =>
                        s.variant &&
                        getColorKey(s.variant.color, s.variant.colorSecundario) === opt.key,
                    );
                    const base = getProductColorValue(opt.color);
                    const sec = opt.colorSecundario ? getProductColorValue(opt.colorSecundario) : null;
                    const isLight =
                      isLightProductColor(opt.color) &&
                      (!opt.colorSecundario || isLightProductColor(opt.colorSecundario));

                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => aplicarMismoColorCombo(opt.color, opt.colorSecundario)}
                        aria-pressed={allMatch}
                        className={`inline-flex items-center gap-1.5 rounded-full border pl-1 pr-2.5 py-1 text-[11px] uppercase tracking-[0.08em] transition-all cursor-pointer ${
                          allMatch
                            ? "border-foreground bg-white font-semibold shadow-2xs"
                            : "border-border bg-white/70 hover:bg-white"
                        }`}
                      >
                        <span
                          className="block h-4 w-4 rounded-full border shrink-0"
                          style={{
                            background: sec ? `linear-gradient(135deg, ${base} 50%, ${sec} 50%)` : base,
                            borderColor: isLight ? "var(--subtle)" : "var(--border)",
                          }}
                        />
                        <span>{formatColorLabel(opt.color, opt.colorSecundario)}</span>
                        {allMatch ? <FiCheck className="h-3 w-3 text-foreground" /> : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            {comboSlots.map((slot, idx) => {
              const usedInOtherSlots = new Map<string, number>();
              comboSlots.forEach((otherSlot, otherIdx) => {
                if (otherIdx === idx || !otherSlot.variant) return;
                const key = getSlotVariantKey(otherSlot.variant);
                usedInOtherSlots.set(key, (usedInOtherSlots.get(key) ?? 0) + 1);
              });

              const rawSlotColors =
                comboColorMode === "mismo"
                  ? compatibleComboColors
                  : getAvailableColorsForSize(productoDisponible, slot.talla);

              const selectedKey = slot.variant
                ? getColorKey(slot.variant.color, slot.variant.colorSecundario)
                : "";

              const slotColors = rawSlotColors.filter((opt) => {
                if (opt.key === selectedKey) return true;
                const candidate = findVariantForSlot(
                  variantesDisponibles,
                  slot.talla,
                  opt.color,
                  opt.colorSecundario,
                );
                if (!candidate) return false;
                const used = usedInOtherSlots.get(getSlotVariantKey(candidate)) ?? 0;
                return getCatalogVariantAvailableStock(candidate) - used > 0;
              });

              return (
                <div
                  key={`${slot.talla}-${idx}`}
                  className="rounded-[var(--radius-md)] border border-border px-4 py-3.5 bg-background"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground">
                      {comboMode === "pareja" ? `Persona ${idx + 1}` : `Integrante ${idx + 1}`} · {slot.talla}
                    </p>
                    <span className="text-xs text-muted">
                      {slot.variant
                        ? `${formatColorLabel(slot.variant.color, slot.variant.colorSecundario)} · ${formatPrice(getCatalogVariantPrice(producto, slot.variant))}`
                        : "Sin stock"}
                    </span>
                  </div>

                  {slotColors.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {slotColors.map((opt) => {
                        const active = opt.key === selectedKey;
                        const base = getProductColorValue(opt.color);
                        const sec = opt.colorSecundario ? getProductColorValue(opt.colorSecundario) : null;
                        const isLight =
                          isLightProductColor(opt.color) &&
                          (!opt.colorSecundario || isLightProductColor(opt.colorSecundario));

                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => seleccionarColorSlot(idx, opt.color, opt.colorSecundario)}
                            aria-pressed={active}
                            className={`flex items-center gap-1.5 rounded-full border pl-1.5 pr-3 py-1 transition-all hover:bg-white active:scale-95 cursor-pointer ${
                              active ? "border-foreground bg-white shadow-2xs" : "border-border bg-transparent"
                            }`}
                          >
                            <span
                              className="block h-5 w-5 rounded-full border shrink-0"
                              style={{
                                background: sec ? `linear-gradient(135deg, ${base} 50%, ${sec} 50%)` : base,
                                borderColor: active ? "var(--foreground)" : isLight ? "var(--subtle)" : "var(--border)",
                              }}
                            />
                            <span className="text-[11px] uppercase tracking-[0.08em] text-foreground">
                              {formatColorLabel(opt.color, opt.colorSecundario)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-danger">
                      Sin colores disponibles en {slot.talla}.
                    </p>
                  )}
                </div>
              );
            })}

            <div className="rounded-[var(--radius-md)] border border-border bg-white px-4 py-3.5 space-y-1.5">
              {comboDescuentoTotal > 0 ? (
                <div className="flex items-center justify-between text-xs font-medium text-emerald-800">
                  <span>
                    {comboPricing?.promocionesAplicadas?.[0]?.nombre || "Descuento"}
                  </span>
                  <span>-{formatPrice(comboDescuentoTotal)}</span>
                </div>
              ) : null}
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-[0.14em] text-foreground font-semibold">
                  Total ({comboSlots.length} prendas)
                </span>
                <span className="font-serif text-xl font-semibold text-foreground">
                  {formatPrice(comboTotalFinal)}
                </span>
              </div>
              {comboValidation.error ? (
                <p className="text-xs text-danger pt-1">{comboValidation.error}</p>
              ) : null}
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={reservarCombo}
              disabled={!comboValidation.valid}
              className="w-full cursor-pointer"
            >
              Agregar combo al carrito
            </Button>
          </div>
        ) : (
          <>
            <div className="space-y-4">
              <div className="rounded-[var(--radius-md)] border border-border px-4 py-5 sm:px-5 bg-background">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <p className="text-[10px] uppercase tracking-[0.22em] text-subtle">
                      Talla
                    </p>
                    {varianteSeleccionada ? (
                      <span className="text-xs text-foreground font-medium">
                        {varianteSeleccionada.talla}
                      </span>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    onClick={openSizeGuide}
                    className="text-[10px] uppercase tracking-[0.16em] text-muted hover:text-foreground underline underline-offset-2 transition-colors cursor-pointer"
                  >
                    Guía de medidas
                  </button>
                </div>

                <div className="mt-4 flex flex-wrap gap-2.5">
                  {tallasDisponibles.map((tallaDisponible) => {
                    const activa = tallaDisponible === varianteSeleccionada?.talla;
                    const varianteTalla =
                      variantesDisponibles.find(
                        (v) =>
                          v.talla === tallaDisponible &&
                          v.color === colorSeleccionado &&
                          (!colorSecundarioSeleccionado || v.colorSecundario === colorSecundarioSeleccionado),
                      ) ?? variantesDisponibles.find((v) => v.talla === tallaDisponible);
                    const precioTalla = getCatalogVariantPrice(producto, varianteTalla);
                    const tieneDiferencia = precioTalla !== producto.precioVenta;

                    return (
                      <button
                        key={tallaDisponible}
                        type="button"
                        onClick={() => seleccionarTalla(tallaDisponible)}
                        className={`min-w-12 rounded-full border px-4 py-2.5 text-sm transition-all active:scale-95 inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                          activa
                            ? "border-foreground bg-foreground text-background"
                            : "border-border bg-white text-foreground hover:border-foreground/50"
                        }`}
                      >
                        <span>{tallaDisponible}</span>
                        {tieneDiferencia ? (
                          <span
                            className={`text-[10px] font-mono tracking-tight ${
                              activa ? "text-background/80" : "text-subtle"
                            }`}
                          >
                            {formatPrice(precioTalla)}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-[var(--radius-md)] border border-border px-4 py-5 sm:px-5 bg-background">
                <div className="flex items-center justify-between gap-4">
                  <p className="text-[10px] uppercase tracking-[0.22em] text-subtle">
                    Color actual
                  </p>
                  <span className="text-xs text-foreground font-medium">
                    {colorSeleccionado || "-"}{colorSecundarioSeleccionado ? ` / ${colorSecundarioSeleccionado}` : ""}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap gap-2.5">
                  {coloresDisponibles.map(({ color, colorSecundario }) => {
                    const activo = color === colorSeleccionado && colorSecundario === colorSecundarioSeleccionado;
                    const colorBase = getProductColorValue(color);
                    const colorSec = colorSecundario ? getProductColorValue(colorSecundario) : null;
                    const coloresClaros = isLightProductColor(color) && (!colorSecundario || isLightProductColor(colorSecundario));

                    return (
                      <button
                        key={`${color}-${colorSecundario || ""}`}
                        type="button"
                        onClick={() => seleccionarColor(color, colorSecundario)}
                        className={`flex items-center gap-2 rounded-full border pl-1.5 pr-3.5 py-1.5 transition-all hover:bg-white active:scale-95 cursor-pointer ${
                          activo ? "border-foreground bg-white shadow-2xs" : "border-border bg-transparent"
                        }`}
                        aria-label={`Seleccionar color ${color}${colorSecundario ? ` y ${colorSecundario}` : ""}`}
                        aria-pressed={activo}
                        title={`${color}${colorSecundario ? ` / ${colorSecundario}` : ""}`}
                      >
                        <span
                          className="block h-6 w-6 rounded-full border shrink-0"
                          style={{
                            background: colorSec ? `linear-gradient(135deg, ${colorBase} 50%, ${colorSec} 50%)` : colorBase,
                            borderColor: activo ? "var(--foreground)" : coloresClaros ? "var(--subtle)" : "var(--border)",
                          }}
                        />
                        <span className="text-[11px] uppercase tracking-[0.12em] text-foreground">
                          {colorSecundario ? `${color} / ${colorSecundario}` : color}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Selector de Cantidad y CTA Principal */}
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="inline-flex items-center justify-center rounded-full border border-border bg-background">
                <button
                  type="button"
                  onClick={() => setCantidad((actual) => Math.max(1, actual - 1))}
                  className="h-12 w-12 text-lg active:scale-90 transition-transform cursor-pointer"
                  aria-label="Reducir cantidad"
                >
                  -
                </button>
                <span className="flex h-12 min-w-12 items-center justify-center text-sm text-foreground font-medium">
                  {cantidad}
                </span>
                <button
                  type="button"
                  onClick={() => setCantidad((actual) => Math.min(stockActual || 1, actual + 1))}
                  className="h-12 w-12 text-lg active:scale-90 transition-transform cursor-pointer"
                  aria-label="Aumentar cantidad"
                  disabled={stockActual <= 0}
                >
                  +
                </button>
              </div>

              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={reservarSeleccion}
                disabled={!varianteSeleccionada || stockActual <= 0}
                className="flex-1 cursor-pointer"
              >
                Añadir al carrito
              </Button>
            </div>
          </>
        )}

        {mensaje ? (
          <p className="rounded-[var(--radius-md)] border border-success/20 px-4 py-3 text-sm bg-success/10 text-success">
            {mensaje}
          </p>
        ) : null}

        {/* Barra de navegacion minimalista: Descripcion, Medidas, Devoluciones y Cambios */}
        <div ref={tabsRef} id="product-details-tabs" className="pt-2 scroll-mt-24">
          <h2 className="font-serif text-xl sm:text-2xl font-normal text-foreground mb-4">
            Detalles del producto
          </h2>
            <nav
              aria-label="Informacion de la prenda"
              className="flex items-center gap-6 sm:gap-8 border-b border-border overflow-x-auto no-scrollbar"
            >
              <button
                type="button"
                onClick={() => setTabActiva("descripcion")}
                className={`pb-3 text-xs sm:text-[13px] uppercase tracking-[0.14em] transition-all whitespace-nowrap cursor-pointer relative ${tabActiva === "descripcion"
                  ? "font-semibold text-foreground border-b-2 border-foreground -mb-[1px]"
                  : "font-normal text-subtle hover:text-foreground"
                  }`}
              >
                Descripción
              </button>

              <button
                type="button"
                onClick={() => setTabActiva("medidas")}
                className={`pb-3 text-xs sm:text-[13px] uppercase tracking-[0.14em] transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 relative ${tabActiva === "medidas"
                  ? "font-semibold text-foreground border-b-2 border-foreground -mb-[1px]"
                  : "font-normal text-subtle hover:text-foreground"
                  }`}
              >
                <span>Medidas</span>
                {varianteSeleccionada?.talla ? (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-border/40 text-muted font-mono tracking-normal normal-case">
                    {varianteSeleccionada.talla}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => setTabActiva("politicas")}
                className={`pb-3 text-xs sm:text-[13px] uppercase tracking-[0.14em] transition-all whitespace-nowrap cursor-pointer relative ${tabActiva === "politicas"
                  ? "font-semibold text-foreground border-b-2 border-foreground -mb-[1px]"
                  : "font-normal text-subtle hover:text-foreground"
                  }`}
              >
                Devoluciones y Cambios
              </button>
            </nav>

            {/* Contenido de las pestañas */}
            <div className="pt-4">
              {/* Pestaña 1: Descripcion */}
              {tabActiva === "descripcion" && (
                <div className="animate-in fade-in-50 duration-200">
                  <p className="max-w-2xl text-sm leading-7 sm:text-[15px] text-muted">
                    {descripcionActual ||
                      "Prenda confeccionada con fibra térmica y materiales de primera calidad, diseñada para brindar abrigo confortable, suavidad y durabilidad con acabados artesanales andinos."}
                  </p>

                  <div className="mt-4 pt-3.5 border-t border-border/50 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-subtle text-[10px] uppercase tracking-wider block">Categoría</span>
                      <span className="font-medium text-foreground">{producto.categoria ?? "Chompas"}</span>
                    </div>
                    <div>
                      <span className="text-subtle text-[10px] uppercase tracking-wider block">Modelo</span>
                      <span className="font-medium text-foreground">{producto.modelo}</span>
                    </div>
                    {producto.sku ? (
                      <div>
                        <span className="text-subtle text-[10px] uppercase tracking-wider block">SKU</span>
                        <span className="font-mono text-muted">{producto.sku}</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              )}

              {/* Pestaña 2: Medidas */}
              {tabActiva === "medidas" && (
                <div className="animate-in fade-in-50 duration-200 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 text-foreground font-medium">
                      <svg className="w-4 h-4 text-subtle" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 6h18M3 12h18M3 18h18" />
                      </svg>
                      <span>
                        Medidas para Talla <strong className="font-bold">{varianteSeleccionada?.talla ?? "estándar"}</strong>
                        {varianteSeleccionada?.color ? ` (${varianteSeleccionada.color})` : ""}
                      </span>
                    </div>
                    <span className="text-[10px] uppercase tracking-wider text-muted font-mono">en centímetros</span>
                  </div>

                  {varianteSeleccionada?.medidas && (
                    varianteSeleccionada.medidas.anchoPecho ||
                    varianteSeleccionada.medidas.anchoHombros ||
                    varianteSeleccionada.medidas.largoTotal ||
                    varianteSeleccionada.medidas.largoMangaHombro ||
                    varianteSeleccionada.medidas.largoMangaAxila
                  ) ? (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                        {varianteSeleccionada.medidas.anchoPecho ? (
                          <div className="p-3 rounded-lg border border-border/80 bg-background/50 shadow-2xs">
                            <p className="text-[10px] text-muted uppercase tracking-wider">Pecho</p>
                            <p className="text-base font-semibold text-foreground mt-0.5 font-mono">
                              {varianteSeleccionada.medidas.anchoPecho} cm
                            </p>
                            <p className="text-[9px] text-subtle mt-0.5">Axila a axila</p>
                          </div>
                        ) : null}
                        {varianteSeleccionada.medidas.anchoHombros ? (
                          <div className="p-3 rounded-lg border border-border/80 bg-background/50 shadow-2xs">
                            <p className="text-[10px] text-muted uppercase tracking-wider">Hombros</p>
                            <p className="text-base font-semibold text-foreground mt-0.5 font-mono">
                              {varianteSeleccionada.medidas.anchoHombros} cm
                            </p>
                            <p className="text-[9px] text-subtle mt-0.5">Costura a costura</p>
                          </div>
                        ) : null}
                        {varianteSeleccionada.medidas.largoTotal ? (
                          <div className="p-3 rounded-lg border border-border/80 bg-background/50 shadow-2xs">
                            <p className="text-[10px] text-muted uppercase tracking-wider">Largo total</p>
                            <p className="text-base font-semibold text-foreground mt-0.5 font-mono">
                              {varianteSeleccionada.medidas.largoTotal} cm
                            </p>
                            <p className="text-[9px] text-subtle mt-0.5">Cuello a base</p>
                          </div>
                        ) : null}
                        {varianteSeleccionada.medidas.largoMangaHombro || varianteSeleccionada.medidas.largoMangaAxila ? (
                          <div className="p-3 rounded-lg border border-border/80 bg-background/50 shadow-2xs">
                            <p className="text-[10px] text-muted uppercase tracking-wider">Manga</p>
                            <p className="text-base font-semibold text-foreground mt-0.5 font-mono">
                              {varianteSeleccionada.medidas.largoMangaHombro ?? varianteSeleccionada.medidas.largoMangaAxila} cm
                            </p>
                            <p className="text-[9px] text-subtle mt-0.5">Largo manga</p>
                          </div>
                        ) : null}
                      </div>
                      <p className="text-[11px] text-subtle leading-relaxed italic">
                        * Medidas tomadas sobre la prenda en superficie plana. Margen artesanal de ±1.5 cm.
                      </p>
                    </>
                  ) : (
                    <div className="rounded-lg border border-dashed border-border p-4 text-center bg-background/40">
                      <p className="text-xs text-muted leading-relaxed">
                        Esta prenda cuenta con corte regular estándar. Si deseas medidas específicas o asesoría con tu talla ideal, contáctanos antes de tu compra.
                      </p>
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 mt-2.5 text-xs font-medium text-[#168f68] hover:underline"
                      >
                        <FaWhatsapp className="w-3.5 h-3.5" />
                        Consultar medidas por WhatsApp
                      </a>
                    </div>
                  )}
                </div>
              )}

              {/* Pestaña 3: Politicas de Devolucion y Cambios */}
              {tabActiva === "politicas" && (
                <div className="animate-in fade-in-50 duration-200 space-y-3">
                  <div className="grid gap-2.5 sm:grid-cols-3 text-left">
                    <div className="p-3 rounded-lg border border-border/80 bg-background/50 shadow-2xs">
                      <div className="flex items-center gap-1.5 mb-1 text-foreground font-medium text-xs">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                        <span>7 días para cambios</span>
                      </div>
                      <p className="text-[11px] text-muted leading-relaxed">
                        Aceptamos cambios de talla o modelo dentro de los primeros 7 días posteriores a la recepción de tu prenda.
                      </p>
                    </div>

                    <div className="p-3 rounded-lg border border-border/80 bg-background/50 shadow-2xs">
                      <div className="flex items-center gap-1.5 mb-1 text-foreground font-medium text-xs">
                        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                        <span>Prenda intacta</span>
                      </div>
                      <p className="text-[11px] text-muted leading-relaxed">
                        La prenda debe estar sin uso, sin lavar y con todas sus etiquetas originales intactas.
                      </p>
                    </div>

                    <div className="p-3 rounded-lg border border-border/80 bg-background/50 shadow-2xs">
                      <div className="flex items-center gap-1.5 mb-1 text-foreground font-medium text-xs">
                        <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                        <span>La Paz y Envíos</span>
                      </div>
                      <p className="text-[11px] text-muted leading-relaxed">
                        Cambios en nuestros puntos de encuentro en La Paz o coordinación de retorno por encomienda nacional.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50 text-xs">
                    <span className="text-[11px] text-subtle">
                      Para coordinar un cambio, contáctanos con tu número de pedido.
                    </span>
                    <Link
                      href="/politicas"
                      className="text-[11px] font-medium text-[#d04d37] hover:underline flex items-center gap-1 shrink-0"
                    >
                      <span>Ver políticas completas</span>
                      <span>→</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>



          {/* Bloque secundario de consulta por WhatsApp */}
          <div className="rounded-[var(--radius-md)] border border-emerald-600/20 bg-emerald-50/70 px-4 py-4 sm:px-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#25d366] text-white shadow-2xs">
                  <FaWhatsapp className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">¿Dudas sobre talla o stock?</p>
                  <p className="text-xs text-muted mt-0.5">
                    {producto.nombre} · {colorWhatsapp} · {tallaWhatsapp}
                  </p>
                </div>
              </div>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-emerald-700/25 bg-white px-4 py-2.5 text-[11px] uppercase tracking-[0.14em] font-semibold text-emerald-800 transition hover:bg-emerald-600 hover:text-white active:scale-[0.98]"
              >
                <FaWhatsapp className="h-3.5 w-3.5" aria-hidden="true" />
                Consultar
              </a>
            </div>
          </div>
      </section>

      {/* Barra fija inferior en móvil para facilitar la compra */}
      <div className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 backdrop-blur-md px-3.5 sm:px-4 pt-2.5 sm:pt-3 pb-2 mobile-safe-bottom shadow-[0_-8px_30px_rgba(0,0,0,0.06)]">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-[0.12em] sm:tracking-[0.14em] text-subtle truncate">
              {isComboFlow
                ? `Combo ${comboSizes.join(" + ")}`
                : `${colorWhatsapp} · Talla ${tallaWhatsapp}`}
            </p>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0">
              <p className={`font-serif text-base sm:text-lg font-semibold leading-tight whitespace-nowrap ${!isComboFlow && tieneRebaja ? "text-danger" : "text-foreground"}`}>
                {formatPrice(isComboFlow ? comboTotalFinal : precioActual)}
              </p>
              {!isComboFlow && precioAnterior ? (
                <span className="text-[11px] sm:text-xs line-through text-subtle whitespace-nowrap">
                  {formatPrice(precioAnterior)}
                </span>
              ) : null}
            </div>
          </div>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={isComboFlow ? reservarCombo : reservarSeleccion}
            disabled={isComboFlow ? !comboValidation.valid : !varianteSeleccionada || stockActual <= 0}
            className="shrink-0 px-4 sm:px-6 py-2.5 sm:py-3 text-[10px] sm:text-[11px] tracking-[0.12em] sm:tracking-[0.16em] whitespace-nowrap"
          >
            {isComboFlow ? "Agregar combo" : "Añadir al carrito"}
          </Button>
        </div>
      </div>

      {/* Modal Lightbox de zoom de imagen */}
      {lightboxOpen && imagenPrincipal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Vista ampliada de ${producto.nombre}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Cerrar vista ampliada"
            className="absolute right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors cursor-pointer"
          >
            <FiX className="h-5 w-5" />
          </button>

          <div
            className="relative h-[80vh] w-full max-w-4xl"
            onClick={(e) => e.stopPropagation()}
          >
            <Image
              src={imagenPrincipal}
              alt={`${producto.nombre} ampliada`}
              fill
              sizes="100vw"
              className="object-contain"
            />
            {imagenesActivas.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Imagen anterior"
                  onClick={() => moverImagen(-1)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-foreground shadow-md cursor-pointer"
                >
                  {"\u2039"}
                </button>
                <button
                  type="button"
                  aria-label="Imagen siguiente"
                  onClick={() => moverImagen(1)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-foreground shadow-md cursor-pointer"
                >
                  {"\u203A"}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal de Ã©xito al agregar producto */}
      {mostrarExito && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="w-full max-w-sm rounded-[24px] border border-border bg-white p-6 shadow-[0_32px_64px_rgba(0,0,0,0.16)] animate-in zoom-in-95 duration-300">
            <div className="mb-5 flex flex-col items-center text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-success/10 text-success">
                <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h3 className="text-xl font-medium text-foreground" style={{ fontFamily: "Georgia, serif" }}>
                {addedComboSummary ? "¡Combo agregado!" : "¡Producto agregado!"}
              </h3>
              <p className="mt-2 text-sm text-muted leading-relaxed">
                {producto.modelo} ha sido añadido a tu carrito correctamente.
              </p>
              <div className="mt-2 text-[10px] uppercase tracking-[0.12em] text-subtle">
                {addedComboSummary
                  ? addedComboSummary
                  : `${varianteSeleccionada?.color} / ${varianteSeleccionada?.talla} · ${cantidad} unidad${cantidad !== 1 ? "es" : ""} · ${formatPrice(precioActual * cantidad)}`}
              </div>
            </div>

            <div className="grid gap-3">
              <Link
                href="/checkout"
                className="block w-full text-center rounded-full bg-foreground py-3.5 text-[11px] uppercase tracking-[0.16em] text-background transition-all hover:opacity-90 active:scale-[0.98]"
              >
                Ir al carrito
              </Link>
              <button
                type="button"
                onClick={() => setMostrarExito(false)}
                className="w-full rounded-full border border-border bg-white py-3.5 text-[11px] uppercase tracking-[0.16em] text-foreground transition-all hover:bg-background active:scale-[0.98]"
              >
                Seguir navegando
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

