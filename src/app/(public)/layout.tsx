import { getServerSession } from "next-auth";
import SiteHeader from "@/components/layout/SiteHeader";
import SiteFooter from "@/components/layout/SiteFooter";
import ChatWidgetClient from "@/components/chat/ChatWidgetClient";
import FloatingWhatsApp from "@/components/layout/FloatingWhatsApp";
import ChristmasTopBanner from "@/components/layout/ChristmasTopBanner";
import ShippingPromoBanner from "@/components/layout/ShippingPromoBanner";
import ChristmasSnow from "@/components/layout/ChristmasSnow";
import ActivePromotionsModal from "@/components/layout/ActivePromotionsModal";
import { authOptions } from "@/lib/auth-options";
import { getPublicPromotions } from "@/lib/promociones-server";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [session, promociones] = await Promise.all([
    getServerSession(authOptions),
    getPublicPromotions(),
  ]);
  const authenticated = Boolean(session && session.user.role === "CLIENTE");

  return (
    <div className="flex min-h-screen flex-col relative">
      <ChristmasSnow />
      <ShippingPromoBanner promociones={promociones} />
      <ChristmasTopBanner />
      <SiteHeader authenticated={authenticated} fullname={session?.user.fullname} email={session?.user.email} />
      <div className="flex-1">{children}</div>
      <SiteFooter />
      <ChatWidgetClient />
      <FloatingWhatsApp />
      <ActivePromotionsModal promociones={promociones} />
    </div>
  );
}
