import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { BrandLogo } from "@/components/home/brand-logo/brand-logo";
import { getSession } from "@/modules/auth/session";
import { AccountMenu } from "../account-menu/account-menu";
import { LogoutButton } from "../logout-button/logout-button";
import styles from "./welcome-shell.module.css";

/**
 * Frame for /welcome and /onboarding (FEAT-004 AC-11, AC-12): a header with
 * the logo and the account part, then the page content.
 * The logo is static; the account part reads the session, so it runs per
 * request inside its own <Suspense> (required with cacheComponents).
 */
export async function WelcomeShell({ children }: { children: ReactNode }) {
  const t = await getTranslations("Marketing");
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <BrandLogo name={t("brand")} />
          <Suspense fallback={null}>
            <HeaderAccount />
          </Suspense>
        </div>
      </header>
      <main id="main" className={styles.main}>
        {children}
      </main>
    </div>
  );
}

/** Avatar + Log out (desktop) or avatar + account menu (phones). */
async function HeaderAccount() {
  await connection();
  const session = await getSession();
  // The page itself redirects to /login; nothing to show here meanwhile.
  if (!session) return null;

  const { name, email } = session.user;
  const t = await getTranslations("Auth.welcome");
  return (
    <div className={styles.account}>
      <span aria-hidden="true" className={styles.avatar}>
        {name.trim().charAt(0).toUpperCase()}
      </span>
      <span className={styles.srOnly}>{t("signedInAs", { name })}</span>
      <div className={styles.desktopLogout}>
        <LogoutButton className={styles.logout} />
      </div>
      <AccountMenu name={name} email={email} />
    </div>
  );
}
