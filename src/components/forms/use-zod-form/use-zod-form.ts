"use client";

import { useState, type FormEvent } from "react";
import type { z } from "zod";

/** Field → error key (a key into the form's `errors` messages, e.g. `Auth.errors`). */
export type FieldErrors<F extends string, K extends string = string> = Partial<
  Record<F, K>
>;

/**
 * Client-side validation with a shared Zod schema (`<module>.schemas.ts`).
 * Error messages in the schema are keys (e.g. `AuthErrorKey`), not display text.
 * - Validates on submit; after the first submit, re-validates as the user types
 *   (which also clears errors that came from the server).
 * - Keeps the first error per field (a key into `Auth.errors`).
 * - On errors, moves focus to the first invalid field in form order.
 * - `showErrors()` puts server errors (e.g. `emailTaken`) under their fields.
 * - `options.pick` chooses which values are checked (e.g. only the changed
 *   fields of an edit form); fields it leaves out are not validated.
 */
export function useZodForm<
  S extends z.ZodObject,
  F extends string,
  K extends string = string,
>(
  schema: S,
  fields: readonly F[],
  options: {
    pick?: (values: Record<F, string>) => Partial<Record<F, string>>;
  } = {},
) {
  const [errors, setErrors] = useState<FieldErrors<F, K>>({});
  const [submitted, setSubmitted] = useState(false);

  function validate(form: HTMLFormElement) {
    const data = new FormData(form);
    const values = Object.fromEntries(
      fields.map((field) => [field, String(data.get(field) ?? "")]),
    ) as Record<F, string>;
    const result = schema.safeParse(
      options.pick ? options.pick(values) : values,
    );
    if (result.success) {
      return { data: result.data, errors: {} as FieldErrors<F, K> };
    }

    const found: FieldErrors<F, K> = {};
    for (const issue of result.error.issues) {
      const field = issue.path[0] as F;
      found[field] ??= issue.message as K;
    }
    return { data: null, errors: found };
  }

  /** Shows `found` and focuses the first field that has an error. Returns false if there were none. */
  function showErrors(
    form: HTMLFormElement,
    found: FieldErrors<F, K>,
  ): boolean {
    setErrors(found);
    const firstInvalid = fields.find((field) => found[field]);
    if (!firstInvalid) return false;
    const input = form.elements.namedItem(firstInvalid);
    if (input instanceof HTMLInputElement) input.focus();
    return true;
  }

  function handleSubmit(
    onValid: (data: z.output<S>, form: HTMLFormElement) => void | Promise<void>,
  ) {
    return async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      const { data, errors: found } = validate(form);
      setSubmitted(true);
      if (showErrors(form, found) || !data) return;
      await onValid(data, form);
    };
  }

  function handleChange(event: FormEvent<HTMLFormElement>) {
    if (submitted) setErrors(validate(event.currentTarget).errors);
  }

  return { errors, handleSubmit, handleChange, showErrors };
}
