import { Suspense } from "react";
import CatalogoGrid from "@/components/catalogo/CatalogoGrid";
import { ReservationExpiredBanner } from "@/components/catalogo/ReservationExpiredBanner";
import { Breadcrumb } from "@/components/ui/Breadcrumb";
import {
  parseComboColorMode,
  parseComboMode,
  parseComboSizes,
  sortSizes,
} from "@/lib/catalogo-combos";
import { getPublicPromotions } from "@/lib/promociones-server";
import {
  catalogVariantIsAvailable,
  unwrapCatalogProducts,
  unwrapCatalogPagination,
  type CatalogProduct,
  type CatalogPaginationMeta,
} from "@/types/catalogo";
import {
  hasActiveTargetedPromotions,
  productHasTargetedPromotion,
} from "@/types/promociones";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Catálogo de Chompas Andinas y Poleras | FitAndes",
  description: "Descubre nuestra colección exclusiva de chompas andinas tejidas con maestría y poleras modernas. Prendas confeccionadas con materiales nobles en Bolivia.",
};

interface PageProps {
  searchParams?: Promise<{
    q?: string;
    busqueda?: string;
    categoria?: string;
    color?: string;
    talla?: string;
    orden?: string;
    soloOfertas?: string;
    page?: string;
    modo?: string;
    tallas?: string;
    colorCombo?: string;
  }>;
}

async function fetchCatalogPage(
  rawApiUrl: string,
  params: {
    q?: string;
    categoria?: string;
    color?: string;
    talla?: string;
    soloOfertas?: boolean;
    page: number;
    limit: number;
  },
) {
  const url = new URL(`${rawApiUrl}/productos/publicos`);
  if (params.q) url.searchParams.set("q", params.q);
  if (params.categoria && params.categoria !== "todas") url.searchParams.set("categoria", params.categoria);
  if (params.color) url.searchParams.set("color", params.color);
  if (params.talla) url.searchParams.set("talla", params.talla);
  if (params.soloOfertas) url.searchParams.set("soloOfertas", "true");
  url.searchParams.set("soloDisponible", "true");
  url.searchParams.set("page", String(params.page));
  url.searchParams.set("limit", String(params.limit));

  return fetch(url.toString(), {
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  })
    .then(async (res) => (res.ok ? res.json() : null))
    .catch(() => null);
}

export default async function CatalogoPage({ searchParams }: PageProps) {
  const resolvedParams = searchParams ? await searchParams : {};
  const queryTerm = resolvedParams.q || resolvedParams.busqueda || "";
  const categoriaParam = resolvedParams.categoria || "";
  const colorParam = resolvedParams.color || "";
  const tallaParam = resolvedParams.talla || "";
  const ordenParam = resolvedParams.orden || "";
  const soloOfertasParam = resolvedParams.soloOfertas === "true" || resolvedParams.soloOfertas === "1";
  const pageParam = Math.max(1, parseInt(resolvedParams.page || "1", 10) || 1);

  const hasClassicFilter = Boolean(
    queryTerm ||
      (categoriaParam && categoriaParam !== "todas") ||
      colorParam ||
      tallaParam ||
      soloOfertasParam ||
      resolvedParams.page,
  );

  const explicitMode = parseComboMode(resolvedParams.modo);
  const tallasCombo = parseComboSizes(resolvedParams.tallas);
  const colorComboMode = parseComboColorMode(resolvedParams.colorCombo);
  const isComboMode = explicitMode === "pareja" || explicitMode === "familiar";
  const shouldShowEntrySelector = !explicitMode && !hasClassicFilter;

  const limitParam = isComboMode || shouldShowEntrySelector ? 100 : 24;

  let productos: CatalogProduct[] = [];
  let pagination: CatalogPaginationMeta = { total: 0, page: pageParam, limit: limitParam, totalPages: 1 };

  const productosConStock = (items: CatalogProduct[]) =>
    items.filter((producto) => producto.variantes.some(catalogVariantIsAvailable));

  const rawApiUrl = process.env.NEXT_PUBLIC_API_URL || process.env.API_URL || "https://control-ventas-azure.vercel.app/api";

  const [firstPageResult, promociones] = await Promise.all([
    fetchCatalogPage(rawApiUrl, {
      q: queryTerm,
      categoria: categoriaParam,
      color: colorParam,
      talla: isComboMode ? "" : tallaParam,
      soloOfertas: soloOfertasParam,
      page: isComboMode ? 1 : pageParam,
      limit: limitParam,
    }),
    getPublicPromotions(),
  ]);

  const shouldMergeTargetedPromoProducts =
    soloOfertasParam && hasActiveTargetedPromotions(promociones);

  async function fetchAllCatalogPages(soloOfertasFlag: boolean): Promise<CatalogProduct[]> {
    const first = await fetchCatalogPage(rawApiUrl, {
      q: queryTerm,
      categoria: categoriaParam,
      color: colorParam,
      talla: isComboMode ? "" : tallaParam,
      soloOfertas: soloOfertasFlag,
      page: 1,
      limit: 100,
    });
    if (!first) return [];

    const initial = productosConStock(unwrapCatalogProducts(first));
    const meta = unwrapCatalogPagination(first);
    if (meta.totalPages <= 1) return initial;

    const remainingPages = Array.from(
      { length: Math.min(meta.totalPages, 5) - 1 },
      (_, idx) => idx + 2,
    );
    const extraResults = await Promise.all(
      remainingPages.map((p) =>
        fetchCatalogPage(rawApiUrl, {
          q: queryTerm,
          categoria: categoriaParam,
          color: colorParam,
          talla: isComboMode ? "" : tallaParam,
          soloOfertas: soloOfertasFlag,
          page: p,
          limit: 100,
        }),
      ),
    );
    const seen = new Set(initial.map((item) => item._id));
    const merged = [...initial];
    for (const extra of extraResults) {
      for (const item of productosConStock(unwrapCatalogProducts(extra))) {
        if (!seen.has(item._id)) {
          seen.add(item._id);
          merged.push(item);
        }
      }
    }
    return merged;
  }

  if (firstPageResult) {
    const firstProducts = productosConStock(unwrapCatalogProducts(firstPageResult));
    pagination = unwrapCatalogPagination(firstPageResult);

    if (isComboMode && pagination.totalPages > 1) {
      const remainingPages = Array.from(
        { length: Math.min(pagination.totalPages, 5) - 1 },
        (_, idx) => idx + 2,
      );
      const extraResults = await Promise.all(
        remainingPages.map((p) =>
          fetchCatalogPage(rawApiUrl, {
            q: queryTerm,
            categoria: categoriaParam,
            color: colorParam,
            soloOfertas: soloOfertasParam,
            page: p,
            limit: 100,
          }),
        ),
      );
      const seen = new Set(firstProducts.map((item) => item._id));
      const merged = [...firstProducts];
      for (const extra of extraResults) {
        for (const item of productosConStock(unwrapCatalogProducts(extra))) {
          if (!seen.has(item._id)) {
            seen.add(item._id);
            merged.push(item);
          }
        }
      }
      productos = merged;
    } else {
      productos = firstProducts;
    }
  }

  if (shouldMergeTargetedPromoProducts) {
    const [allOffersProducts, allCatalogProducts] = await Promise.all([
      pagination.totalPages > 1 || pageParam > 1
        ? fetchAllCatalogPages(true)
        : Promise.resolve(productos),
      fetchAllCatalogPages(false),
    ]);
    const targetedProducts = allCatalogProducts.filter((item) =>
      productHasTargetedPromotion(item, promociones),
    );
    const seen = new Set(allOffersProducts.map((item) => item._id));
    const merged = [...allOffersProducts];
    for (const item of targetedProducts) {
      if (!seen.has(item._id)) {
        seen.add(item._id);
        merged.push(item);
      }
    }
    productos = merged;
  }

  const tallasDisponiblesGlobal = sortSizes(
    Array.from(
      new Set(
        productos.flatMap((p) =>
          p.variantes.filter(catalogVariantIsAvailable).map((v) => v.talla),
        ),
      ),
    ),
  );

  const breadcrumbLabel =
    explicitMode === "pareja"
      ? "Combo Pareja"
      : explicitMode === "familiar"
        ? "Combo Familiar"
        : null;

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-5 sm:py-8 lg:py-10">
        <Breadcrumb
          items={
            breadcrumbLabel
              ? [
                  { label: "Inicio", href: "/" },
                  { label: "Catálogo", href: "/catalogo?modo=completo" },
                  { label: breadcrumbLabel },
                ]
              : categoriaParam && categoriaParam !== "todas"
                ? [
                    { label: "Inicio", href: "/" },
                    { label: "Catálogo", href: "/catalogo?modo=completo" },
                    { label: categoriaParam },
                  ]
                : soloOfertasParam
                  ? [
                      { label: "Inicio", href: "/" },
                      { label: "Catálogo", href: "/catalogo?modo=completo" },
                      { label: "Ofertas" },
                    ]
                  : [{ label: "Inicio", href: "/" }, { label: "Catálogo" }]
          }
          className="mb-6 sm:mb-8"
        />

        <Suspense fallback={null}>
          <ReservationExpiredBanner />
        </Suspense>

        <Suspense fallback={<CatalogoSkeleton />}>
          <CatalogoGrid
            productos={productos}
            promociones={promociones}
            pagination={isComboMode || shouldMergeTargetedPromoProducts ? undefined : pagination}
            tallasDisponiblesGlobal={tallasDisponiblesGlobal}
            filtroInicial={{
              busqueda: queryTerm,
              categoria: categoriaParam,
              color: colorParam,
              talla: tallaParam,
              orden: ordenParam,
              soloOfertas: soloOfertasParam,
              page: pageParam,
              modo: explicitMode ?? (hasClassicFilter ? "completo" : null),
              tallasCombo,
              colorCombo: colorComboMode,
            }}
          />
        </Suspense>
      </div>
    </main>
  );
}

function CatalogoSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-10">
      <div className="hidden lg:block rounded-[24px] border border-border bg-white p-6 animate-pulse h-96" />
      <div className="grid grid-cols-2 gap-4 sm:gap-6 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="overflow-hidden rounded-[24px] border border-border bg-white animate-pulse">
            <div className="aspect-[3/4] bg-surface-soft" />
            <div className="p-4 sm:p-5 flex flex-col gap-3">
              <div className="h-4 w-2/3 rounded bg-surface" />
              <div className="h-6 w-1/3 rounded bg-surface" />
              <div className="h-3 w-1/2 rounded bg-surface" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
