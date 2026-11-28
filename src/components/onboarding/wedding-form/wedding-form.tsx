"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRight, CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/forms/form-field/form-field";
import {
  useZodForm,
  type FieldErrors,
} from "@/components/forms/use-zod-form/use-zod-form";
import {
  COUPLE_NAME_MAX,
  WEDDING_CITY_MAX,
  createWeddingSchema,
  type CreateWeddingInput,
  type WeddingErrorKey,
} from "@/modules/weddings/weddings.schemas";
import styles from "./wedding-form.module.css";

const FIELDS = ["brideName", "groomName", "weddingDate", "city"] as const;
type Field = (typeof FIELDS)[number];

type ApiError = {
  error?: {
    code?: string;
    details?: { path?: string; message?: string }[];
  };
};

type WeddingFormProps = {
  /** Allowed date range as `YYYY-MM-DD`, from `weddingDateBounds()` on the server. */
  minDate: string;
  maxDate: string;
};

export function WeddingForm({ minDate, maxDate }: WeddingFormProps) {
  const t = useTranslations("Onboarding");
  const router = useRouter();
  const { errors, handleSubmit, handleChange, showErrors } = useZodForm<
    typeof createWeddingSchema,
    Field,
    WeddingErrorKey
  >(createWeddingSchema, FIELDS);
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const formErrorRef = useRef<HTMLParagraphElement>(null);
  /** Set after a successful create; reset when the page is hidden. */
  const submittedFormRef = useRef<HTMLFormElement | null>(null);

  // Move focus to a form-level error so keyboard and screen-reader users notice it.
  useEffect(() => {
    if (formError) formErrorRef.current?.focus();
  }, [formError]);

  // With cacheComponents, Next.js keeps visited pages alive (hidden); reset
  // here so going back doesn't show "Creating wedding…" with old values.
  useEffect(() => {
    return () => {
      const form = submittedFormRef.current;
      if (!form) return;
      submittedFormRef.current = null;
      form.reset();
      setPending(false);
    };
  }, []);

  const errorFor = (field: Field) => {
    const key = errors[field];
    return key ? t(`errors.${key}`) : undefined;
  };

  async function submit(data: CreateWeddingInput, form: HTMLFormElement) {
    setPending(true);
    setFormError(null);

    let response: Response;
    try {
      response = await fetch("/api/weddings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    } catch {
      setFormError(t("errors.generic"));
      setPending(false);
      return;
    }

    // Switch on the error code, never on the message (API Design §2).
    const body =
      response.status === 201
        ? null
        : ((await response.json().catch(() => null)) as ApiError | null);
    const code = body?.error?.code;

    // Created, or already has a wedding (one per account): show it.
    if (response.status === 201 || code === "WEDDING_EXISTS") {
      submittedFormRef.current = form;
      router.push("/welcome");
      return; // stay "pending" until /welcome shows
    }
    if (code === "UNAUTHENTICATED") {
      router.push("/login");
      return;
    }

    if (code === "VALIDATION_FAILED") {
      const found: FieldErrors<Field, WeddingErrorKey> = {};
      for (const detail of body?.error?.details ?? []) {
        const field = FIELDS.find((name) => name === detail.path);
        const key = detail.message;
        if (field && key && t.has(`errors.${key}`)) {
          found[field] ??= key as WeddingErrorKey;
        }
      }
      if (!showErrors(form, found)) setFormError(t("errors.generic"));
    } else {
      setFormError(t("errors.generic"));
    }
    setPending(false);
  }

  return (
    <form
      noValidate
      className={styles.form}
      onChange={handleChange}
      onSubmit={handleSubmit(submit)}
    >
      <FormField
        id="wedding-bride-name"
        name="brideName"
        label={t("fields.brideName")}
        placeholder={t("fields.brideNamePlaceholder")}
        autoComplete="off"
        maxLength={COUPLE_NAME_MAX}
        required
        hint={t("fields.nameHint")}
        error={errorFor("brideName")}
      />
      <FormField
        id="wedding-groom-name"
        name="groomName"
        label={t("fields.groomName")}
        placeholder={t("fields.groomNamePlaceholder")}
        autoComplete="off"
        maxLength={COUPLE_NAME_MAX}
        required
        hint={t("fields.nameHint")}
        error={errorFor("groomName")}
      />
      <FormField
        id="wedding-date"
        name="weddingDate"
        type="date"
        label={t("fields.weddingDate")}
        min={minDate}
        max={maxDate}
        required
        hint={t("fields.weddingDateHint")}
        error={errorFor("weddingDate")}
      />
      <FormField
        id="wedding-city"
        name="city"
        label={t("fields.city")}
        placeholder={t("fields.cityPlaceholder")}
        autoComplete="address-level2"
        maxLength={WEDDING_CITY_MAX}
        hint={t("fields.cityHint")}
        error={errorFor("city")}
      />

      {formError && (
        <p
          ref={formErrorRef}
          role="alert"
          tabIndex={-1}
          className={styles.formError}
        >
          <CircleAlert aria-hidden="true" className={styles.formErrorIcon} />
          {formError}
        </p>
      )}

      <Button type="submit" disabled={pending} className={styles.submit}>
        {pending ? t("submitting") : t("submit")}
        {!pending && (
          <ArrowRight aria-hidden="true" className={styles.submitIcon} />
        )}
      </Button>
    </form>
  );
}
