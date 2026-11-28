import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { WelcomeShell } from "@/components/auth/welcome-shell/welcome-shell";
import {
  WelcomeCard,
  WelcomeCardSkeleton,
} from "@/components/auth/welcome-card/welcome-card";
import { WeddingCard } from "@/components/onboarding/wedding-card/wedding-card";
import { getSession } from "@/modules/auth/session";
import { getMyWedding } from "@/modules/weddings/get-my-wedding";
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
      <Suspense fallback={<WelcomeCardSkeleton />}>
        <CurrentUser />
      </Suspense>
    </WelcomeShell>
  );
}

async function CurrentUser() {
  // getSession() compares the session's expiry with the current time;
  // connection() keeps that out of prerendering (it runs per request only).
  await connection();
  const session = await getSession();
  if (!session) redirect("/login");

  // FEAT-003: no wedding yet → set one up first.
  const wedding = await getMyWedding(session.user.id);
  if (!wedding) redirect("/onboarding");

  return (
    <WelcomeCard name={session.user.name} email={session.user.email}>
      <WeddingCard
        brideName={wedding.brideName}
        groomName={wedding.groomName}
        weddingDate={wedding.weddingDate}
        city={wedding.city}
        slug={wedding.slug}
        siteHost={new URL(appEnv().APP_URL).host}
      />
    </WelcomeCard>
  );
}
