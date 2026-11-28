import { getTranslations } from "next-intl/server";
import { CalendarDays, MapPin } from "lucide-react";
import { EditWeddingTrigger } from "../edit-wedding-dialog/edit-wedding-dialog";
import styles from "./wedding-card.module.css";

/**
 * "Sunday, 14 February 2027" (FEAT-004 AC-1). The app's next-intl locale is
 * plain "en", which Intl treats as US English ("Sunday, February 14, 2027"),
 * and next-intl's per-call locale override is ignored by our fixed request
 * config, so the card formats with Indian English directly.
 * timeZone UTC: show the stored calendar day, whatever the server's zone.
 */
const weddingDateFormat = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "full",
  timeZone: "UTC",
});

type WeddingCardProps = {
  brideName: string;
  groomName: string;
  /** Stored as UTC midnight of the chosen day. */
  weddingDate: Date;
  /** Optional; without it the card shows "Add wedding location". */
  city?: string;
  /** From `daysUntilWedding()`: 0 = today, negative = passed (no countdown). */
  daysToGo: number;
  slug: string;
  /** Host the guest site will live on, e.g. "makemymarriage.in". */
  siteHost: string;
};

/**
 * FEAT-004: the wedding preview on /welcome. Must be rendered inside
 * `EditWeddingDialog`, which its Edit / Add location buttons open.
 */
export async function WeddingCard({
  brideName,
  groomName,
  weddingDate,
  city,
  daysToGo,
  slug,
  siteHost,
}: WeddingCardProps) {
  const t = await getTranslations("Onboarding.card");
  const names = { bride: brideName, groom: groomName };
  const showCountdown = daysToGo >= 0;

  return (
    <section className={styles.card} aria-labelledby="wedding-title">
      <p className={styles.pill}>
        <span aria-hidden="true" className={styles.pillDot} />
        {t("label")}
      </p>

      {/* Mobile only: the couple's initials, e.g. "A & A". */}
      <span aria-hidden="true" className={styles.monogram}>
        {t("monogram", {
          bride: brideName.charAt(0).toUpperCase(),
          groom: groomName.charAt(0).toUpperCase(),
        })}
      </span>

      <h1 id="wedding-title" className={styles.title}>
        {t("title", names)}
      </h1>
      <p className={styles.couple}>{t("coupleNames", names)}</p>

      <div aria-hidden="true" className={styles.divider}>
        <span className={styles.dividerLine} />
        <span className={styles.dividerDotSmall} />
        <span className={styles.dividerDiamond} />
        <span className={styles.dividerDotSmall} />
        <span className={styles.dividerLine} />
      </div>

      <div className={showCountdown ? styles.panels : styles.panelsSingle}>
        <dl className={styles.details}>
          <div className={styles.detail}>
            <span aria-hidden="true" className={styles.detailBadge}>
              <CalendarDays className={styles.detailIcon} />
            </span>
            <div className={styles.detailText}>
              <dt className={styles.detailLabel}>{t("date")}</dt>
              <dd className={styles.detailValue}>
                {weddingDateFormat.format(weddingDate)}
              </dd>
            </div>
          </div>

          <div aria-hidden="true" className={styles.detailDivider} />

          <div className={styles.detail}>
            <span aria-hidden="true" className={styles.detailBadge}>
              <MapPin className={styles.detailIcon} />
            </span>
            <div className={styles.detailText}>
              <dt className={styles.detailLabel}>{t("city")}</dt>
              <dd className={city ? styles.detailValue : styles.detailAction}>
                {city ?? <EditWeddingTrigger kind="location" />}
              </dd>
            </div>
          </div>
        </dl>

        {showCountdown && (
          <div className={styles.countdown}>
            <p className={styles.countdownLabel}>{t("countdown")}</p>
            {daysToGo === 0 ? (
              <p className={styles.today}>{t("today")}</p>
            ) : (
              <p className={styles.countdownValue}>
                {/* Seen as a big number + label; read as one phrase. */}
                <span aria-hidden="true" className={styles.countdownNumber}>
                  {daysToGo}
                </span>
                <span aria-hidden="true" className={styles.countdownUnit}>
                  {t("daysToGoUnit", { days: daysToGo })}
                </span>
                <span className={styles.srOnly}>
                  {t("daysToGo", { days: daysToGo })}
                </span>
              </p>
            )}
          </div>
        )}
      </div>

      <div className={styles.actions}>
        <EditWeddingTrigger kind="edit" />
        <p className={styles.website}>
          <span className={styles.websiteLabel}>{t("website")}</span>{" "}
          <span className={styles.websiteValue}>
            {siteHost}/{slug}
          </span>
        </p>
        <p className={styles.websiteNote}>{t("websiteNote")}</p>
      </div>
    </section>
  );
}

/** Same frame as the card while the session loads, so nothing jumps. */
export async function WeddingCardSkeleton() {
  const t = await getTranslations("Onboarding.card");
  return (
    <div className={styles.skeleton} role="status">
      <p className={styles.loading}>{t("loading")}</p>
    </div>
  );
}
