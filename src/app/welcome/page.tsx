import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { WelcomeShell } from "@/components/auth/welcome-shell/welcome-shell";
import { EditWeddingDialog } from "@/components/onboarding/edit-wedding-dialog/edit-wedding-dialog";
import {
  WeddingCard,
  WeddingCardSkeleton,
} from "@/components/onboarding/wedding-card/wedding-card";
import { getSession } from "@/modules/auth/session";
import { daysUntilWedding } from "@/modules/weddings/countdown";
import { getMyWedding } from "@/modules/weddings/get-my-wedding";
import { weddingDateBounds } from "@/modules/weddings/weddings.schemas";
import { appEnv } from "@/server/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth.welcome");
  return { title: t("metaTitle"), robots: { index: false } };
}

// The shell is static; only the part that reads the session cookie runs per
// request, inside <Suspense> (required with cacheComponents).
export default function WelcomePage() {
  return (
    <WelcomeShell>
      <Suspense fallback={<WeddingCardSkeleton />}>
        <WeddingPreview />
      </Suspense>
    </WelcomeShell>
  );
}

async function WeddingPreview() {
  // getSession() and the countdown use the current time; connection() keeps
  // them out of prerendering (they run per request only).
  await connection();
  const session = await getSession();
  if (!session) redirect("/login");

  // FEAT-003: no wedding yet → set one up first.
  const wedding = await getMyWedding(session.user.id);
  if (!wedding) redirect("/onboarding");

  // FEAT-004: today in India, computed on every request (no client clock).
  const now = new Date();
  const { min, max } = weddingDateBounds(now);
  const weddingDate = wedding.weddingDate.toISOString().slice(0, 10);

  return (
    <EditWeddingDialog
      weddingId={wedding.id}
      initialValues={{
        brideName: wedding.brideName,
        groomName: wedding.groomName,
        weddingDate,
        city: wedding.city ?? "",
      }}
      minDate={min}
      maxDate={max}
    >
      <WeddingCard
        brideName={wedding.brideName}
        groomName={wedding.groomName}
        weddingDate={wedding.weddingDate}
        city={wedding.city}
        daysToGo={daysUntilWedding(wedding.weddingDate, now)}
        slug={wedding.slug}
        siteHost={new URL(appEnv().APP_URL).host}
      />
    </EditWeddingDialog>
  );
}
