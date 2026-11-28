import { getFormatter, getTranslations } from "next-intl/server";
import styles from "./wedding-card.module.css";

type WeddingCardProps = {
  brideName: string;
  groomName: string;
  /** Stored as UTC midnight of the chosen day. */
  weddingDate: Date;
  /** Optional; the row is left out when not given. */
  city?: string;
  slug: string;
  /** Host the guest site will live on, e.g. "makemymarriage.in". */
  siteHost: string;
};

/** The user's wedding on /welcome: couple, date, city (if given) and the (not yet live) web address. */
export async function WeddingCard({
  brideName,
  groomName,
  weddingDate,
  city,
  slug,
  siteHost,
}: WeddingCardProps) {
  const t = await getTranslations("Onboarding.card");
  const format = await getFormatter();
  return (
    <section className={styles.card} aria-labelledby="wedding-card-title">
      <h2 id="wedding-card-title" className={styles.title}>
        {t("title")}
      </h2>
      <dl className={styles.details}>
        <div className={styles.detail}>
          <dt className={styles.detailLabel}>{t("couple")}</dt>
          <dd className={styles.detailValue}>
            {t("coupleNames", { bride: brideName, groom: groomName })}
          </dd>
        </div>
        <div className={styles.detail}>
          <dt className={styles.detailLabel}>{t("date")}</dt>
          <dd className={styles.detailValue}>
            {/* timeZone UTC: show the stored calendar day, whatever the server's zone. */}
            {format.dateTime(weddingDate, {
              dateStyle: "full",
              timeZone: "UTC",
            })}
          </dd>
        </div>
        {city && (
          <div className={styles.detail}>
            <dt className={styles.detailLabel}>{t("city")}</dt>
            <dd className={styles.detailValue}>{city}</dd>
          </div>
        )}
        <div className={styles.detail}>
          <dt className={styles.detailLabel}>{t("website")}</dt>
          <dd className={styles.website}>
            {siteHost}/{slug}
          </dd>
          <dd className={styles.note}>{t("websiteNote")}</dd>
        </div>
      </dl>
    </section>
  );
}
