import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FiTag } from "react-icons/fi";
import ProductoDetalleCliente from "@/components/catalogo/ProductoDetalleCliente";
import { Breadcrumb } from "@/components/ui/Breadcrumb";
import {
  parseComboColorMode,
  parseComboMode,
  parseComboSizes,
} from "@/lib/catalogo-combos";
import { imagenesDeProducto } from "@/lib/catalogo-imagenes";
import { formatPriceRange } from "@/lib/format";
import { SITE_URL } from "@/lib/constants";
import { getPublicPromotions } from "@/lib/promociones-server";
import {
  catalogProductHasSale,
  filterCatalogAvailableVariants,
  getCatalogProductDiscountPercent,
  getCatalogProductListPriceRange,
  getCatalogProductPriceRange,
  unwrapCatalogProducts,
  type CatalogProduct,
} from "@/types/catalogo";
import {
  formatPromotionBadgeLabel,
  getApplicablePromotionsForProduct,
} from "@/types/promociones";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || process.env.API_URL || "https://control-ventas-azure.vercel.app/api";
  try {
    const res = await fetch(`${baseUrl}/productos/publicos/${id}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return { title: "Prenda de Calidad | FitAndes" };
    const p = (await res.json()) as CatalogProduct;
    const fotos = imagenesDeProducto(p);
    const title = `${p.nombre} - ${p.modelo} | FitAndes`;
    const description = `${p.modelo} de FitAndes. Calidad boliviana garantizada con materiales nobles. Disponible para entrega inmediata y despacho nacional.`;

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        url: `${SITE_URL}/catalogo/${id}`,
        images: fotos.length > 0 ? [{ url: fotos[0], width: 800, height: 1000, alt: p.nombre }] : [],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: fotos.length > 0 ? [fotos[0]] : [],
      },
    };
  } catch {
    return { title: "Prenda de Calidad | FitAndes" };
  }
}

async function getProductosRelacionados(id: string, categoria?: string | null): Promise<CatalogProduct[]> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || process.env.API_URL || "https://control-ventas-azure.vercel.app/api";

  // 1. Intentar endpoint oficial de prendas relacionadas
  try {
    const res = await fetch(`${baseUrl}/productos/publicos/${id}/relacionados`, {
      next: { revalidate: 120 },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const data = await res.json();
      const items = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
      if (items.length > 0) return items.slice(0, 4);
    }
  } catch {
    // Fallback silencioso
  }

  // 2. Fallback: buscar prendas de la misma categoría
  if (!categoria) return [];
  try {
    const res = await fetch(
      `${baseUrl}/productos/publicos?categoria=${encodeURIComponent(categoria)}&soloDisponible=true&limit=6`,
      {
        next: { revalidate: 120 },
        signal: AbortSignal.timeout(5000),
      }
    );
    if (res.ok) {
      const data = await res.json();
      const items = unwrapCatalogProducts(data);
      return items.filter((p) => p._id !== id).slice(0, 4);
    }
  } catch {
    return [];
  }
  return [];
}

export default async function ProductoDetallePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { id } = await params;
  const { color, talla, modo, tallas: tallasParam, colorCombo } = await searchParams;
  const comboMode = parseComboMode(typeof modo === "string" ? modo : undefined);
  const comboSizes = parseComboSizes(typeof tallasParam === "string" ? tallasParam : undefined);
  const comboColorMode = parseComboColorMode(typeof colorCombo === "string" ? colorCombo : undefined);
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || process.env.API_URL || "https://control-ventas-azure.vercel.app/api";
  let res: Response;

  try {
    res = await fetch(`${baseUrl}/productos/publicos/${id}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    notFound();
  }

  if (!res.ok) notFound();

  const producto = filterCatalogAvailableVariants((await res.json()) as CatalogProduct);
  const colores = Array.from(new Set(producto.variantes.map((v) => v.color))) as string[];
  const tallas = Array.from(new Set(producto.variantes.map((v) => v.talla))) as string[];
  const fotos = imagenesDeProducto(producto);

  // Obtener productos relacionados y promociones automáticas vigentes en paralelo
  const [relacionados, promociones] = await Promise.all([
    getProductosRelacionados(producto._id, producto.categoria),
    getPublicPromotions(),
  ]);
  const promocionesProducto = getApplicablePromotionsForProduct(producto, promociones);

  // Datos estructurados JSON-LD para motores de búsqueda
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${producto.nombre} - ${producto.modelo}`,
    image: fotos[0] || undefined,
    description: `${producto.nombre} - ${producto.modelo}. Calidad y Confort.`,
    brand: {
      "@type": "Brand",
      name: "FitAndes",
    },
    offers: {
      "@type": "Offer",
      priceCurrency: "BOB",
      price: producto.precioVenta,
      availability: "https://schema.org/InStock",
      url: `${SITE_URL}/catalogo/${producto._id}`,
    },
  };

  const comboQuery = new URLSearchParams();
  if (comboMode) comboQuery.set("modo", comboMode);
  if ((comboMode === "pareja" || comboMode === "familiar") && comboSizes.length > 0) {
    comboQuery.set("tallas", comboSizes.join(","));
    if (comboColorMode === "libre") comboQuery.set("colorCombo", "libre");
  }
  const catalogBackHref = comboQuery.toString() ? `/catalogo?${comboQuery.toString()}` : "/catalogo?modo=completo";

  const breadcrumbItems = [
    { label: "Inicio", href: "/" },
    { label: "Catálogo", href: catalogBackHref },
    ...(producto.categoria
      ? [{ label: producto.categoria, href: `/catalogo?modo=completo&categoria=${encodeURIComponent(producto.categoria)}` }]
      : []),
    { label: producto.nombre },
  ];

  return (
    <main className="min-h-screen bg-background text-foreground pb-28 lg:pb-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-5 sm:py-8 lg:py-10">
        <Breadcrumb items={breadcrumbItems} className="mb-6 sm:mb-8" />

        <ProductoDetalleCliente
          producto={producto}
          colores={colores}
          tallas={tallas}
          promociones={promocionesProducto}
          colorInicial={typeof color === "string" ? color : undefined}
          tallaInicial={typeof talla === "string" ? talla : undefined}
          comboMode={comboMode}
          comboSizes={comboSizes}
          comboColorMode={comboColorMode}
        />

        {/* Sección de Productos Relacionados */}
        {relacionados.length > 0 && (
          <section className="mt-16 sm:mt-24 pt-10 border-t border-border">
            <div className="flex items-end justify-between mb-8">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-subtle mb-2">
                  Recomendaciones
                </p>
                <h2 className="text-2xl sm:text-3xl font-serif text-foreground">
                  También te podría gustar
                </h2>
              </div>
              <Link
                href="/catalogo"
                className="text-xs uppercase tracking-[0.14em] text-muted hover:text-foreground transition-colors hidden sm:block"
              >
                Ver todo el catálogo →
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
              {relacionados.map((item) => {
                const itemFotos = imagenesDeProducto(item);
                const itemDescuento = getCatalogProductDiscountPercent(item);
                const itemTieneRebaja = catalogProductHasSale(item);
                const itemPriceRange = getCatalogProductPriceRange(item);
                const itemListRange = itemTieneRebaja ? getCatalogProductListPriceRange(item) : null;
                const itemPromos = getApplicablePromotionsForProduct(item, promociones);
                const itemPromoBadges = itemPromos.slice(0, 2);
                const extraMobilePromos = Math.max(0, itemPromos.length - 1);

                return (
                  <Link key={item._id} href={`/catalogo/${item._id}`} className="group block h-full">
                    <article className="h-full flex flex-col overflow-hidden rounded-[20px] sm:rounded-[var(--radius-lg)] border border-border bg-white transition-all duration-300 hover:-translate-y-1 active:scale-[0.98] hover:shadow-[0_14px_30px_rgba(0,0,0,0.06)]">
                      <div className="relative aspect-[3/4] overflow-hidden bg-background">
                        {(itemDescuento > 0 || itemPromoBadges.length > 0) && (
                          <div className="absolute left-2 top-2 sm:left-2.5 sm:top-2.5 z-10 flex flex-col items-start gap-1 max-w-[calc(100%-1rem)] sm:max-w-[calc(100%-1.25rem)]">
                            {itemDescuento > 0 && (
                              <span className="rounded-full bg-danger px-2 py-0.5 sm:px-2.5 text-[9px] sm:text-[10px] font-semibold uppercase text-white tracking-[0.08em] sm:tracking-[0.1em]">
                                -{itemDescuento}%
                              </span>
                            )}
                            {itemPromoBadges.map((promo, idx) => (
                              <span
                                key={promo._id ?? promo.id ?? idx}
                                title={promo.descripcion || promo.nombre}
                                className={`${idx > 0 ? "hidden sm:inline-flex" : "inline-flex"} items-center gap-1 rounded-full bg-emerald-950/88 px-2 py-0.5 sm:px-2.5 text-[8.5px] sm:text-[9px] font-semibold uppercase text-emerald-50 tracking-[0.06em] sm:tracking-[0.08em] max-w-full`}
                              >
                                <FiTag className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                <span className="truncate">{formatPromotionBadgeLabel(promo)}</span>
                                {idx === 0 && extraMobilePromos > 0 ? (
                                  <span className="sm:hidden shrink-0 rounded-full bg-white/15 px-1 text-[8px]">
                                    +{extraMobilePromos}
                                  </span>
                                ) : null}
                              </span>
                            ))}
                          </div>
                        )}
                        {itemFotos.length > 0 ? (
                          <Image
                            src={itemFotos[0]}
                            alt={item.nombre}
                            fill
                            sizes="(max-width: 768px) 50vw, 25vw"
                            className="object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-subtle/30">
                            Prenda
                          </div>
                        )}
                      </div>
                      <div className="p-3 sm:p-4 flex-1 flex flex-col">
                        <p className="text-[9.5px] sm:text-[10px] uppercase tracking-[0.12em] text-subtle truncate">
                          {item.nombre}
                        </p>
                        <h3 className="mt-1 text-[13px] sm:text-sm font-medium text-foreground truncate">
                          {item.modelo}
                        </h3>
                        <div className="mt-auto pt-2 flex flex-col gap-0.5 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-1.5">
                          <p className={`text-[15px] sm:text-base leading-tight font-serif font-semibold ${itemTieneRebaja ? "text-danger" : "text-foreground"}`}>
                            {formatPriceRange(itemPriceRange)}
                          </p>
                          {itemListRange && (
                            <span className="text-[11px] sm:text-xs line-through text-subtle leading-tight">
                              {formatPriceRange(itemListRange)}
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
