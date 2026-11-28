import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import styles from "./onboarding-card.module.css";

/** Frame for /onboarding: heading, short intro, then the form. */
export async function OnboardingCard({ children }: { children: ReactNode }) {
  const t = await getTranslations("Onboarding");
  return (
    <section className={styles.card} aria-labelledby="onboarding-title">
      <div className={styles.intro}>
        <h1 id="onboarding-title" className={styles.title}>
          {t("title")}
        </h1>
        <p className={styles.subtitle}>{t("subtitle")}</p>
      </div>
      {children}
    </section>
  );
}

/** Same size as the card while the session loads, so nothing jumps. */
export async function OnboardingCardSkeleton() {
  const t = await getTranslations("Onboarding");
  return (
    <div className={styles.card} role="status">
      <p className={styles.loading}>{t("loading")}</p>
    </div>
  );
}
