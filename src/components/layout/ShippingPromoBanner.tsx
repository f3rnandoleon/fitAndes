"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FiTruck } from "react-icons/fi";
import {
  formatPromotionConditionsHint,
  getActiveShippingPromotions,
  type PublicPromotion,
} from "@/types/promociones";

interface Props {
  promociones: PublicPromotion[];
}

const HIDDEN_PATH_PREFIXES = ["/login", "/registro", "/pagar"];

export default function ShippingPromoBanner({ promociones }: Props) {
  const pathname = usePathname();

  if (pathname && HIDDEN_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return null;
  }

  const shippingPromos = getActiveShippingPromotions(promociones);
  if (shippingPromos.length === 0) return null;

  const primary = shippingPromos[0];
  const conditionsHint = formatPromotionConditionsHint(primary);
  const subtitle = primary.descripcion?.trim() || conditionsHint;

  return (
    <aside
      aria-label="Promoción de envío"
      className="bg-emerald-950 text-emerald-50 text-[11px] sm:text-xs py-2 px-3 border-b border-emerald-900/70 relative z-40"
    >
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-center">
        <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-[0.12em]">
          <FiTruck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{primary.nombre || "Envío gratis"}</span>
        </span>
        {subtitle ? (
          <span className="text-emerald-100/90">— {subtitle}</span>
        ) : null}
        <Link
          href="/catalogo"
          className="underline underline-offset-4 font-medium hover:text-white transition-colors"
        >
          Ver catálogo
        </Link>
      </div>
    </aside>
  );
}
