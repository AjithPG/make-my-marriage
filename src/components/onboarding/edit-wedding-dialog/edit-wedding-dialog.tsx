"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { MapPinPlus, PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  WeddingForm,
  type WeddingFormValues,
} from "../wedding-form/wedding-form";
import styles from "./edit-wedding-dialog.module.css";

/** `edit` = Edit wedding details; `location` = Add wedding location (focus on the city). */
type TriggerKind = "edit" | "location";

type DialogApi = {
  openFrom: (kind: TriggerKind, opener: HTMLButtonElement) => void;
  editTriggerRef: React.RefObject<HTMLButtonElement | null>;
};

const EditWeddingContext = createContext<DialogApi | null>(null);

type EditWeddingDialogProps = {
  weddingId: string;
  initialValues: WeddingFormValues;
  /** Allowed date range as `YYYY-MM-DD` (today in India … +3 years). */
  minDate: string;
  maxDate: string;
  /** The wedding card; its `EditWeddingTrigger`s open this dialog. */
  children: ReactNode;
};

/**
 * FEAT-004: one "Edit wedding details" dialog for the card. Triggers inside
 * `children` open it; after a save the page data is refreshed, a polite
 * "Wedding details saved" is announced and focus returns to the Edit button.
 * While that refresh is running the dialog doesn't reopen (a click waits for
 * it): the form would otherwise start from the old values and the next save
 * could undo the previous one.
 */
export function EditWeddingDialog({
  weddingId,
  initialValues,
  minDate,
  maxDate,
  children,
}: EditWeddingDialogProps) {
  const t = useTranslations("Onboarding");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [focusCity, setFocusCity] = useState(false);
  const [message, setMessage] = useState("");
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const editTriggerRef = useRef<HTMLButtonElement | null>(null);
  const savedRef = useRef(false);
  /** True until the refreshed card (and new `initialValues`) has arrived. */
  const [refreshing, startRefresh] = useTransition();
  /** A click that came in during the refresh; opened once it's done. */
  const queuedOpenRef = useRef<{
    kind: TriggerKind;
    opener: HTMLButtonElement;
  } | null>(null);

  useEffect(() => {
    const queued = queuedOpenRef.current;
    if (refreshing || !queued) return;
    queuedOpenRef.current = null;
    openNow(queued.kind, queued.opener);
  }, [refreshing]);

  function openFrom(kind: TriggerKind, opener: HTMLButtonElement) {
    if (refreshing) {
      queuedOpenRef.current = { kind, opener };
      return;
    }
    openNow(kind, opener);
  }

  function openNow(kind: TriggerKind, opener: HTMLButtonElement) {
    openerRef.current = opener;
    savedRef.current = false;
    setFocusCity(kind === "location");
    setMessage(""); // so the next "saved" is announced again
    setOpen(true);
  }

  function onSaved(changed: boolean) {
    savedRef.current = changed;
    setOpen(false);
    if (!changed) return;
    setMessage(t("edit.saved"));
    // Re-render the server card with the new details. Inside a transition,
    // so `refreshing` stays true until the new `initialValues` are here.
    startRefresh(() => router.refresh());
  }

  return (
    <EditWeddingContext.Provider value={{ openFrom, editTriggerRef }}>
      {children}

      <p role="status" aria-live="polite" className={styles.liveRegion}>
        {message}
      </p>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={styles.content}
          closeLabel={t("edit.close")}
          onOpenAutoFocus={(event) => {
            // Default: the first field. "Add wedding location": the city field.
            if (!focusCity) return;
            event.preventDefault();
            document.getElementById("wedding-city")?.focus();
          }}
          onCloseAutoFocus={(event) => {
            // After a save the "Add wedding location" button may be gone,
            // so focus goes to the Edit button; otherwise back to the opener.
            event.preventDefault();
            const opener = openerRef.current;
            const target =
              savedRef.current || !opener?.isConnected
                ? editTriggerRef.current
                : opener;
            target?.focus();
          }}
        >
          <DialogHeader className={styles.header}>
            <DialogTitle className={styles.title}>
              {t("edit.title")}
            </DialogTitle>
            <DialogDescription className={styles.description}>
              {t("edit.description")}
            </DialogDescription>
          </DialogHeader>
          <WeddingForm
            mode="edit"
            weddingId={weddingId}
            initialValues={initialValues}
            minDate={minDate}
            maxDate={maxDate}
            onSaved={onSaved}
            onCancel={() => setOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </EditWeddingContext.Provider>
  );
}

/** A button inside `EditWeddingDialog` that opens it. */
export function EditWeddingTrigger({ kind }: { kind: TriggerKind }) {
  const t = useTranslations("Onboarding.card");
  const api = useContext(EditWeddingContext);
  if (!api)
    throw new Error("EditWeddingTrigger must be inside EditWeddingDialog");

  if (kind === "location") {
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        className={styles.locationTrigger}
        onClick={(event) => api.openFrom("location", event.currentTarget)}
      >
        <MapPinPlus aria-hidden="true" className={styles.locationIcon} />
        {t("addLocation")}
      </button>
    );
  }

  return (
    <Button
      ref={api.editTriggerRef}
      type="button"
      aria-haspopup="dialog"
      className={styles.editTrigger}
      onClick={(event) => api.openFrom("edit", event.currentTarget)}
    >
      <PencilLine aria-hidden="true" className={styles.editIcon} />
      {t("edit")}
    </Button>
  );
}
