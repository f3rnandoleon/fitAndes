import {
  imagenesDeProducto,
  imagenesDeVariante,
  primeraImagenDeVariante,
} from "@/lib/catalogo-imagenes";
import { sortProductColors } from "@/lib/product-colors";
import {
  catalogVariantIsAvailable,
  getCatalogVariantAvailableStock,
  type CatalogProduct,
  type CatalogVariant,
} from "@/types/catalogo";

export type CatalogComboMode = "completo" | "pareja" | "familiar";
export type ComboColorMode = "mismo" | "libre";

export interface ComboColorOption {
  color: string;
  colorSecundario?: string | null;
  key: string;
}

const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL", "4XL"];

export function parseComboMode(value?: string | null): CatalogComboMode | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === "completo" || normalized === "pareja" || normalized === "familiar") {
    return normalized;
  }
  return null;
}

export function parseComboColorMode(value?: string | null): ComboColorMode {
  return value?.trim().toLowerCase() === "libre" ? "libre" : "mismo";
}

export function parseComboSizes(value?: string | null): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 8);
}

export function serializeComboSizes(sizes: string[]): string {
  return sizes
    .map((item) => item.trim())
    .filter(Boolean)
    .join(",");
}

export function compareSizes(a: string, b: string): number {
  const idxA = SIZE_ORDER.indexOf(a.trim().toUpperCase());
  const idxB = SIZE_ORDER.indexOf(b.trim().toUpperCase());
  if (idxA !== -1 && idxB !== -1) return idxA - idxB;
  if (idxA !== -1) return -1;
  if (idxB !== -1) return 1;
  return a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });
}

export function sortSizes(sizes: string[]): string[] {
  return [...sizes].sort(compareSizes);
}

export function getColorKey(color: string, colorSecundario?: string | null): string {
  return `${color.trim().toLowerCase()}::${(colorSecundario ?? "").trim().toLowerCase()}`;
}

export function formatColorLabel(color: string, colorSecundario?: string | null): string {
  return colorSecundario ? `${color} / ${colorSecundario}` : color;
}

function normalizeSizeKey(size: string): string {
  return size.trim().toLowerCase();
}

export function countRequiredSizes(sizes: string[]): Map<string, { label: string; count: number }> {
  const counts = new Map<string, { label: string; count: number }>();
  for (const raw of sizes) {
    const label = raw.trim();
    if (!label) continue;
    const key = normalizeSizeKey(label);
    const current = counts.get(key);
    if (current) {
      current.count += 1;
    } else {
      counts.set(key, { label, count: 1 });
    }
  }
  return counts;
}

function getAvailableVariants(product: CatalogProduct): CatalogVariant[] {
  return product.variantes.filter(catalogVariantIsAvailable);
}

function sortComboColorOptions(options: ComboColorOption[]): ComboColorOption[] {
  const orderedNames = sortProductColors(Array.from(new Set(options.map((o) => o.color))));
  const orderMap = new Map(orderedNames.map((name, index) => [name.toLowerCase(), index]));
  return [...options].sort((a, b) => {
    const idxA = orderMap.get(a.color.toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
    const idxB = orderMap.get(b.color.toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
    if (idxA !== idxB) return idxA - idxB;
    return formatColorLabel(a.color, a.colorSecundario).localeCompare(
      formatColorLabel(b.color, b.colorSecundario),
      "es",
      { sensitivity: "base" },
    );
  });
}

/**
 * Devuelve los colores del producto que tienen stock suficiente para TODAS las tallas del combo.
 */
export function getCompatibleComboColors(product: CatalogProduct, sizes: string[]): ComboColorOption[] {
  const required = countRequiredSizes(sizes);
  if (required.size === 0) return [];

  const available = getAvailableVariants(product);
  const byColor = new Map<
    string,
    {
      option: ComboColorOption;
      stockBySize: Map<string, number>;
    }
  >();

  for (const variant of available) {
    const cKey = getColorKey(variant.color, variant.colorSecundario);
    const sKey = normalizeSizeKey(variant.talla);
    const stock = getCatalogVariantAvailableStock(variant);
    if (stock <= 0) continue;

    let entry = byColor.get(cKey);
    if (!entry) {
      entry = {
        option: {
          color: variant.color,
          colorSecundario: variant.colorSecundario,
          key: cKey,
        },
        stockBySize: new Map(),
      };
      byColor.set(cKey, entry);
    }
    entry.stockBySize.set(sKey, (entry.stockBySize.get(sKey) ?? 0) + stock);
  }

  const compatible: ComboColorOption[] = [];
  for (const entry of byColor.values()) {
    let allSizesCovered = true;
    for (const [sKey, req] of required.entries()) {
      if ((entry.stockBySize.get(sKey) ?? 0) < req.count) {
        allSizesCovered = false;
        break;
      }
    }
    if (allSizesCovered) {
      compatible.push(entry.option);
    }
  }

  return sortComboColorOptions(compatible);
}

/**
 * Devuelve los colores disponibles de un producto para una talla específica.
 */
export function getAvailableColorsForSize(product: CatalogProduct, size: string): ComboColorOption[] {
  const targetKey = normalizeSizeKey(size);
  const map = new Map<string, ComboColorOption>();
  for (const variant of getAvailableVariants(product)) {
    if (normalizeSizeKey(variant.talla) !== targetKey) continue;
    const key = getColorKey(variant.color, variant.colorSecundario);
    if (!map.has(key)) {
      map.set(key, {
        color: variant.color,
        colorSecundario: variant.colorSecundario,
        key,
      });
    }
  }
  return sortComboColorOptions(Array.from(map.values()));
}

/**
 * Evalúa si un producto tiene stock suficiente para armar el combo de tallas elegido.
 */
export function productMatchesCombo(
  product: CatalogProduct,
  sizes: string[],
  colorMode: ComboColorMode,
): boolean {
  const required = countRequiredSizes(sizes);
  if (required.size === 0) return true;

  if (colorMode === "mismo") {
    return getCompatibleComboColors(product, sizes).length > 0;
  }

  const available = getAvailableVariants(product);
  const stockBySize = new Map<string, number>();
  for (const variant of available) {
    const sKey = normalizeSizeKey(variant.talla);
    stockBySize.set(sKey, (stockBySize.get(sKey) ?? 0) + getCatalogVariantAvailableStock(variant));
  }

  for (const [sKey, req] of required.entries()) {
    if ((stockBySize.get(sKey) ?? 0) < req.count) {
      return false;
    }
  }

  return true;
}

/**
 * Colores relevantes a mostrar en la tarjeta del catálogo según el modo de combo.
 */
export function getComboDisplayColors(
  product: CatalogProduct,
  sizes: string[],
  colorMode: ComboColorMode,
): ComboColorOption[] {
  if (sizes.length === 0) {
    const unique = new Map<string, ComboColorOption>();
    for (const variant of getAvailableVariants(product)) {
      const key = getColorKey(variant.color, variant.colorSecundario);
      if (!unique.has(key)) {
        unique.set(key, {
          color: variant.color,
          colorSecundario: variant.colorSecundario,
          key,
        });
      }
    }
    return sortComboColorOptions(Array.from(unique.values()));
  }

  if (colorMode === "mismo") {
    return getCompatibleComboColors(product, sizes);
  }

  const compatibleSameColor = getCompatibleComboColors(product, sizes);
  const compatibleKeys = new Set(compatibleSameColor.map((c) => c.key));
  const sizeKeys = new Set(sizes.map(normalizeSizeKey));
  const otherColors = new Map<string, ComboColorOption>();

  for (const variant of getAvailableVariants(product)) {
    if (!sizeKeys.has(normalizeSizeKey(variant.talla))) continue;
    const key = getColorKey(variant.color, variant.colorSecundario);
    if (!compatibleKeys.has(key) && !otherColors.has(key)) {
      otherColors.set(key, {
        color: variant.color,
        colorSecundario: variant.colorSecundario,
        key,
      });
    }
  }

  return [...compatibleSameColor, ...sortComboColorOptions(Array.from(otherColors.values()))];
}

/**
 * Devuelve las variantes con stock que corresponden a las tallas y colores elegibles del combo.
 */
export function getComboEligibleVariants(
  product: CatalogProduct,
  sizes: string[],
  colorMode: ComboColorMode,
  colorFilter?: string,
): CatalogVariant[] {
  const available = getAvailableVariants(product);
  const normalizedFilter = colorFilter?.trim().toLowerCase();

  if (sizes.length === 0) {
    if (!normalizedFilter) return available;
    return available.filter((variant) => variant.color.trim().toLowerCase() === normalizedFilter);
  }

  const sizeKeys = new Set(sizes.map(normalizeSizeKey));
  const displayColors = getComboDisplayColors(product, sizes, colorMode);
  const allowedColorKeys = new Set(
    displayColors
      .filter((option) => !normalizedFilter || option.color.trim().toLowerCase() === normalizedFilter)
      .map((option) => option.key),
  );

  return available.filter((variant) => {
    if (!sizeKeys.has(normalizeSizeKey(variant.talla))) return false;
    return allowedColorKeys.has(getColorKey(variant.color, variant.colorSecundario));
  });
}

/**
 * Devuelve únicamente las imágenes de variantes disponibles compatibles con el combo activo.
 */
export function getComboDisplayImages(
  product: CatalogProduct,
  sizes: string[],
  colorMode: ComboColorMode,
  colorFilter?: string,
): string[] {
  const eligibleVariants = getComboEligibleVariants(product, sizes, colorMode, colorFilter);
  if (eligibleVariants.length === 0) {
    return [];
  }

  const images: string[] = [];
  const seen = new Set<string>();

  for (const variant of eligibleVariants) {
    const candidates = colorFilter ? imagenesDeVariante(variant) : [primeraImagenDeVariante(variant)];
    for (const img of candidates) {
      if (img && !seen.has(img)) {
        seen.add(img);
        images.push(img);
      }
    }
  }

  if (images.length > 0) {
    return images;
  }

  return imagenesDeProducto({ ...product, variantes: eligibleVariants });
}

export function buildComboSearchParams(options: {
  modo?: CatalogComboMode | null;
  tallas?: string[];
  colorCombo?: ComboColorMode;
}): URLSearchParams {
  const params = new URLSearchParams();
  if (options.modo) {
    params.set("modo", options.modo);
  }
  if ((options.modo === "pareja" || options.modo === "familiar") && options.tallas && options.tallas.length > 0) {
    params.set("tallas", serializeComboSizes(options.tallas));
    if (options.colorCombo === "libre") {
      params.set("colorCombo", "libre");
    }
  }
  return params;
}
