import {
  type AddError,
  MAX_LABEL_LENGTH,
  MAX_LIST_CODE_UNITS,
  MAX_OPTIONS,
  MAX_WEIGHT,
} from '../domain/options';
import { MAX_NAME_LENGTH, MAX_WHEELS, type WheelsError } from '../domain/saved-wheel';
import type { Language } from '../domain/language';
import { EN, type Limits, type Messages } from './en';
import { ES } from './es';

export type { Messages };

/** One for each language in LANGUAGES, or this doesn't compile. */
export const MESSAGES: Readonly<Record<Language, Messages>> = { en: EN, es: ES };

/** What a signal holds in place of a message, so that one on the screen changes language with the rest (ADR 0011). */
export type Say = (t: Messages) => string;

export const LIMITS: Limits = {
  list: MAX_LIST_CODE_UNITS,
  label: MAX_LABEL_LENGTH,
  options: MAX_OPTIONS,
  weight: MAX_WEIGHT,
  name: MAX_NAME_LENGTH,
  wheels: MAX_WHEELS,
};

export function sayAddError(error: AddError): Say {
  return (t) => t.addErrors[error](LIMITS);
}

export function sayWheelsError(error: WheelsError): Say {
  return (t) => t.wheelsErrors[error](LIMITS);
}
