import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { WelcomeShell } from "@/components/auth/welcome-shell/welcome-shell";
import {
  OnboardingCard,
  OnboardingCardSkeleton,
} from "@/components/onboarding/onboarding-card/onboarding-card";
import { WeddingForm } from "@/components/onboarding/wedding-form/wedding-form";
import { getSession } from "@/modules/auth/session";
import { getMyWedding } from "@/modules/weddings/get-my-wedding";
import { weddingDateBounds } from "@/modules/weddings/weddings.schemas";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Onboarding");
  return { title: t("metaTitle"), robots: { index: false } };
}

// FEAT-003. The shell is static; the part that reads the session runs per
// request inside <Suspense> (required with cacheComponents).
export default function OnboardingPage() {
  return (
    <WelcomeShell>
      <Suspense fallback={<OnboardingCardSkeleton />}>
        <Onboarding />
      </Suspense>
    </WelcomeShell>
  );
}

async function Onboarding() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login");
  // One wedding per account: nothing to set up if it already exists.
  if (await getMyWedding(session.user.id)) redirect("/welcome");

  // Computed per request (today in India), so the date picker's range is current.
  const { min, max } = weddingDateBounds();
  return (
    <OnboardingCard>
      <WeddingForm minDate={min} maxDate={max} />
    </OnboardingCard>
  );
}
