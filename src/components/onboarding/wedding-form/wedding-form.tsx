"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRight, CircleAlert } from "lucide-react";
import type { z } from "zod";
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
  updateWeddingFieldsSchema,
  type WeddingErrorKey,
} from "@/modules/weddings/weddings.schemas";
import styles from "./wedding-form.module.css";

const FIELDS = ["brideName", "groomName", "weddingDate", "city"] as const;
export type WeddingField = (typeof FIELDS)[number];

/** The form's values as typed; `weddingDate` is `YYYY-MM-DD`, `city` may be "". */
export type WeddingFormValues = Record<WeddingField, string>;

type ApiError = {
  error?: {
    code?: string;
    details?: { path?: string; message?: string }[];
  };
};

type CommonProps = {
  /** Allowed date range as `YYYY-MM-DD`, from `weddingDateBounds()` on the server. */
  minDate: string;
  maxDate: string;
};

type CreateProps = CommonProps & { mode?: "create" };

type EditProps = CommonProps & {
  mode: "edit";
  weddingId: string;
  /** Pre-filled values; only fields that differ from these are sent. */
  initialValues: WeddingFormValues;
  /** `changed` is false when nothing was edited (no request was sent). */
  onSaved: (changed: boolean) => void;
  onCancel: () => void;
};

type WeddingFormProps = CreateProps | EditProps;

/**
 * FEAT-003 create (`POST /api/weddings`, then /welcome) and FEAT-004 edit
 * (`PATCH /api/weddings/:id` with only the changed fields, then `onSaved`).
 * Same fields, rules, errors and focus behaviour in both modes.
 */
export function WeddingForm(props: WeddingFormProps) {
  const { minDate, maxDate } = props;
  const edit = props.mode === "edit" ? props : null;
  const t = useTranslations("Onboarding");
  const router = useRouter();

  /** Edit mode: the fields whose (trimmed) value differs from the initial one. */
  function pickChanged(values: WeddingFormValues) {
    const changed: Partial<WeddingFormValues> = {};
    if (!edit) return values;
    for (const field of FIELDS) {
      const value = values[field].trim();
      if (value !== edit.initialValues[field].trim()) changed[field] = value;
    }
    return changed;
  }

  // Edit mode checks only the changed fields: a wedding whose date has passed
  // can still change its city (FEAT-004 AC-8).
  const schema: z.ZodObject = edit
    ? updateWeddingFieldsSchema
    : createWeddingSchema;
  const { errors, handleSubmit, handleChange, showErrors } = useZodForm<
    z.ZodObject,
    WeddingField,
    WeddingErrorKey
  >(schema, FIELDS, edit ? { pick: pickChanged } : {});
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

  const errorFor = (field: WeddingField) => {
    const key = errors[field];
    return key ? t(`errors.${key}`) : undefined;
  };

  function readValues(form: HTMLFormElement): WeddingFormValues {
    const data = new FormData(form);
    const value = (field: WeddingField) => String(data.get(field) ?? "");
    return {
      brideName: value("brideName"),
      groomName: value("groomName"),
      weddingDate: value("weddingDate"),
      city: value("city"),
    };
  }

  async function submit(data: Record<string, unknown>, form: HTMLFormElement) {
    // Edit: send only what changed, e.g. { "city": "Thrissur" } or { "city": "" }.
    const payload = edit ? pickChanged(readValues(form)) : data;
    if (edit && Object.keys(payload).length === 0) {
      edit.onSaved(false); // nothing changed → no request (AC-7)
      return;
    }

    setPending(true);
    setFormError(null);

    let response: Response;
    try {
      response = await fetch(
        edit ? `/api/weddings/${edit.weddingId}` : "/api/weddings",
        {
          method: edit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
    } catch {
      setFormError(t("errors.generic"));
      setPending(false);
      return;
    }

    if (edit && response.ok) {
      setPending(false);
      edit.onSaved(true);
      return;
    }

    // Switch on the error code, never on the message (API Design §2).
    const body =
      response.status === 201
        ? null
        : ((await response.json().catch(() => null)) as ApiError | null);
    const code = body?.error?.code;

    // Created, or already has a wedding (one per account): show it.
    if (!edit && (response.status === 201 || code === "WEDDING_EXISTS")) {
      submittedFormRef.current = form;
      router.push("/welcome");
      return; // stay "pending" until /welcome shows
    }
    if (code === "UNAUTHENTICATED") {
      router.push("/login");
      return;
    }

    if (code === "VALIDATION_FAILED") {
      const found: FieldErrors<WeddingField, WeddingErrorKey> = {};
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

  const initial = edit?.initialValues;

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
        defaultValue={initial?.brideName}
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
        defaultValue={initial?.groomName}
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
        defaultValue={initial?.weddingDate}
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
        defaultValue={initial?.city}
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

      {edit ? (
        <div className={styles.editActions}>
          <Button
            type="button"
            variant="outline"
            onClick={edit.onCancel}
            className={styles.cancel}
          >
            {t("edit.cancel")}
          </Button>
          <Button type="submit" disabled={pending} className={styles.save}>
            {pending ? t("edit.saving") : t("edit.save")}
          </Button>
        </div>
      ) : (
        <Button type="submit" disabled={pending} className={styles.submit}>
          {pending ? t("submitting") : t("submit")}
          {!pending && (
            <ArrowRight aria-hidden="true" className={styles.submitIcon} />
          )}
        </Button>
      )}
    </form>
  );
}
