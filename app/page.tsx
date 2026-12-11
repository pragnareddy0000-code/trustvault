import { auth } from "@/lib/auth/server";
import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { LandingHero } from "@/components/landing/LandingHero";
import {
  LandingFeatures,
  LandingHowItWorks,
  LandingSecurity,
} from "@/components/landing/LandingSections";
import { LandingFooter } from "@/components/landing/LandingFooter";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let isAuthenticated = false;
  try {
    const result = await auth.getSession();
    const data = (
      result as {
        data?: { user?: { id?: string; emailVerified?: boolean } } | null;
      }
    )?.data;
    if (data?.user?.id && data.user.emailVerified !== false) {
      isAuthenticated = true;
    }
  } catch {
    // Auth env vars may not be configured during initial setup
  }

  return (
    <div className="min-h-screen bg-[#F5F5F5] text-[#111111]">
      <LandingNavbar isAuthenticated={isAuthenticated} />
      <main>
        <LandingHero isAuthenticated={isAuthenticated} />
        <LandingFeatures />
        <LandingHowItWorks />
        <LandingSecurity />
      </main>
      <LandingFooter isAuthenticated={isAuthenticated} />
    </div>
  );
}
