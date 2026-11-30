"use client";

import { useState } from "react";
import { FiArrowLeft, FiGrid, FiHeart, FiPlus, FiTrash2, FiUsers } from "react-icons/fi";
import {
  sortSizes,
  type CatalogComboMode,
  type ComboColorMode,
} from "@/lib/catalogo-combos";

const FALLBACK_SIZES = ["XS", "S", "M", "L", "XL"];

interface CatalogoComboSelectorProps {
  availableSizes: string[];
  initialMode?: CatalogComboMode | null;
  initialSizes?: string[];
  initialColorMode?: ComboColorMode;
  onSelectCompleteCatalog: () => void;
  onApplyCombo: (mode: "pareja" | "familiar", sizes: string[], colorMode: ComboColorMode) => void;
  onCancel?: () => void;
}

function buildInitialSlots(
  mode: "pareja" | "familiar",
  existingSizes: string[],
  availableSizes: string[],
): string[] {
  const targetCount = mode === "pareja" ? 2 : Math.max(3, existingSizes.length || 3);
  const defaults = availableSizes.length > 0 ? availableSizes : FALLBACK_SIZES;
  const fallbackFirst = defaults[0] ?? "S";
  const fallbackSecond = defaults[1] ?? fallbackFirst;

  return Array.from({ length: targetCount }, (_, index) => {
    if (existingSizes[index]) return existingSizes[index];
    if (index === 0) return defaults.includes("S") ? "S" : fallbackFirst;
    if (index === 1) return defaults.includes("M") ? "M" : fallbackSecond;
    return defaults.includes("L") ? "L" : defaults[Math.min(index, defaults.length - 1)] ?? fallbackFirst;
  });
}

export default function CatalogoComboSelector({
  availableSizes,
  initialMode = null,
  initialSizes = [],
  initialColorMode = "mismo",
  onSelectCompleteCatalog,
  onApplyCombo,
  onCancel,
}: CatalogoComboSelectorProps) {
  const sizesList = availableSizes.length > 0 ? sortSizes(availableSizes) : FALLBACK_SIZES;

  const [stepMode, setStepMode] = useState<"pareja" | "familiar" | null>(
    initialMode === "pareja" || initialMode === "familiar" ? initialMode : null,
  );
  const [selectedSlots, setSelectedSlots] = useState<string[]>(() =>
    initialMode === "pareja" || initialMode === "familiar"
      ? buildInitialSlots(initialMode, initialSizes, sizesList)
      : [],
  );
  const [colorMode, setColorMode] = useState<ComboColorMode>(initialColorMode);

  function startComboStep(mode: "pareja" | "familiar") {
    setStepMode(mode);
    setSelectedSlots(buildInitialSlots(mode, initialMode === mode ? initialSizes : [], sizesList));
  }

  function updateSlot(index: number, size: string) {
    setSelectedSlots((prev) => prev.map((item, idx) => (idx === index ? size : item)));
  }

  function addFamiliarSlot() {
    if (selectedSlots.length >= 6) return;
    const defaultSize = sizesList.includes("M") ? "M" : sizesList[0] ?? "M";
    setSelectedSlots((prev) => [...prev, defaultSize]);
  }

  function removeFamiliarSlot(index: number) {
    if (selectedSlots.length <= 3) return;
    setSelectedSlots((prev) => prev.filter((_, idx) => idx !== index));
  }

  function handleConfirm() {
    if (!stepMode) return;
    const clean = selectedSlots.map((s) => s.trim()).filter(Boolean);
    if (stepMode === "pareja" && clean.length < 2) return;
    if (stepMode === "familiar" && clean.length < 3) return;
    onApplyCombo(stepMode, clean, colorMode);
  }

  if (stepMode === null) {
    return (
      <section
        aria-label="Seleccionar modo de catálogo"
        className="rounded-[24px] border border-border bg-white p-5 sm:p-8 shadow-sm"
      >
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-serif text-2xl sm:text-3xl font-normal text-foreground">
            ¿Qué deseas ver?
          </h1>
          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="text-[11px] uppercase tracking-[0.14em] text-muted hover:text-foreground cursor-pointer"
            >
              Cerrar
            </button>
          ) : null}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={onSelectCompleteCatalog}
            className="group flex items-center sm:flex-col sm:items-start gap-4 sm:gap-3 text-left rounded-[18px] border border-border bg-background/60 p-4 sm:p-5 transition-all hover:border-foreground hover:bg-white cursor-pointer"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-white text-foreground group-hover:bg-foreground group-hover:text-background transition-colors">
              <FiGrid className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-serif text-lg text-foreground">Ver catálogo completo</h2>
              <p className="text-xs text-muted">Todas las prendas</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => startComboStep("pareja")}
            className="group flex items-center sm:flex-col sm:items-start gap-4 sm:gap-3 text-left rounded-[18px] border border-border bg-background/60 p-4 sm:p-5 transition-all hover:border-accent hover:bg-white cursor-pointer"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-accent/25 bg-accent/10 text-accent group-hover:bg-accent group-hover:text-white transition-colors">
              <FiHeart className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-serif text-lg text-foreground">Ver combo pareja</h2>
              <p className="text-xs text-muted">2 tallas combinadas</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => startComboStep("familiar")}
            className="group flex items-center sm:flex-col sm:items-start gap-4 sm:gap-3 text-left rounded-[18px] border border-border bg-background/60 p-4 sm:p-5 transition-all hover:border-foreground hover:bg-white cursor-pointer"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-white text-foreground group-hover:bg-foreground group-hover:text-background transition-colors">
              <FiUsers className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-serif text-lg text-foreground">Ver combo familiar</h2>
              <p className="text-xs text-muted">3 o más tallas</p>
            </div>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={`Configurar tallas para combo ${stepMode}`}
      className="rounded-[24px] border border-border bg-white p-5 sm:p-8 shadow-sm"
    >
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setStepMode(null)}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-[11px] uppercase tracking-[0.12em] text-foreground hover:border-foreground transition-colors cursor-pointer"
        >
          <FiArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Atrás
        </button>

        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
          {stepMode === "pareja" ? "Combo pareja" : "Combo familiar"}
        </span>

        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="text-[11px] uppercase tracking-[0.12em] text-muted hover:text-foreground cursor-pointer"
          >
            Cerrar
          </button>
        ) : (
          <span className="w-10" />
        )}
      </div>

      <h2 className="mt-4 font-serif text-xl sm:text-2xl font-normal text-foreground">
        Elige las tallas
      </h2>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {selectedSlots.map((selectedSize, index) => (
          <div
            key={index}
            className="rounded-[18px] border border-border bg-background/60 p-3.5 flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground">
                {stepMode === "pareja" ? `Persona ${index + 1}` : `Integrante ${index + 1}`}
              </span>
              {stepMode === "familiar" && selectedSlots.length > 3 ? (
                <button
                  type="button"
                  onClick={() => removeFamiliarSlot(index)}
                  aria-label={`Quitar integrante ${index + 1}`}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] uppercase text-danger hover:bg-danger/10 cursor-pointer"
                >
                  <FiTrash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              ) : (
                <span className="text-[11px] font-semibold text-foreground">{selectedSize}</span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {sizesList.map((size) => {
                const active = selectedSize === size;
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => updateSlot(index, size)}
                    aria-pressed={active}
                    className={`min-w-10 rounded-full border px-3 py-1.5 text-xs font-medium uppercase transition-all active:scale-95 cursor-pointer ${
                      active
                        ? "border-foreground bg-foreground text-background"
                        : "border-border bg-white text-foreground hover:border-foreground/50"
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {stepMode === "familiar" && selectedSlots.length < 6 ? (
          <button
            type="button"
            onClick={addFamiliarSlot}
            className="rounded-[18px] border border-dashed border-border bg-background/30 p-3.5 flex items-center justify-center gap-2 text-muted hover:border-foreground hover:text-foreground transition-colors min-h-[84px] cursor-pointer"
          >
            <FiPlus className="h-4 w-4" aria-hidden="true" />
            <span className="text-xs font-medium uppercase tracking-[0.12em]">Agregar talla</span>
          </button>
        ) : null}
      </div>

      <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-border">
        <div className="inline-flex rounded-full border border-border bg-background p-1 w-fit">
          <button
            type="button"
            onClick={() => setColorMode("mismo")}
            aria-pressed={colorMode === "mismo"}
            className={`rounded-full px-3.5 py-1.5 text-[11px] uppercase tracking-[0.1em] transition-colors cursor-pointer ${
              colorMode === "mismo"
                ? "bg-foreground text-background font-semibold"
                : "text-muted hover:text-foreground"
            }`}
          >
            Mismo color
          </button>
          <button
            type="button"
            onClick={() => setColorMode("libre")}
            aria-pressed={colorMode === "libre"}
            className={`rounded-full px-3.5 py-1.5 text-[11px] uppercase tracking-[0.1em] transition-colors cursor-pointer ${
              colorMode === "libre"
                ? "bg-foreground text-background font-semibold"
                : "text-muted hover:text-foreground"
            }`}
          >
            Colores distintos
          </button>
        </div>

        <button
          type="button"
          onClick={handleConfirm}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-accent px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-white shadow-xs hover:bg-accent-hover transition-all active:scale-95 cursor-pointer"
        >
          Ver prendas ({selectedSlots.join(" + ")}) →
        </button>
      </div>
    </section>
  );
}
