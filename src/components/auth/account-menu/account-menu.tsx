"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Menu, X } from "lucide-react";
import { LogoutButton } from "../logout-button/logout-button";
import styles from "./account-menu.module.css";

type AccountMenuProps = {
  name: string;
  email: string;
};

/**
 * FEAT-004 AC-12, phones only (< 768px): a menu button that opens a small
 * panel with the user's name, email and Log out. Same keyboard pattern as
 * `home/mobile-nav`: Esc closes it and focus returns to the button.
 */
export function AccountMenu({ name, email }: AccountMenuProps) {
  const t = useTranslations("Auth.welcome");
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
        toggleRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  return (
    <div className={styles.accountMenu}>
      <button
        ref={toggleRef}
        type="button"
        className={styles.toggle}
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label={t("openAccountMenu")}
        onClick={() => setIsOpen((open) => !open)}
      >
        {isOpen ? (
          <X aria-hidden="true" className={styles.toggleIcon} />
        ) : (
          <Menu aria-hidden="true" className={styles.toggleIcon} />
        )}
      </button>

      <section
        id={panelId}
        aria-label={t("accountMenu")}
        className={styles.panel}
        hidden={!isOpen}
      >
        <p className={styles.name}>{name}</p>
        <p className={styles.email}>{email}</p>
        <LogoutButton />
      </section>
    </div>
  );
}
