import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { CEDULA_LENGTH } from '../lib/cedula';
import { SHEET_BLANKS } from '../lib/letter';
import { templateParts } from '../lib/template';
import cityData from '../data/cities.json' with { type: 'json' };
import type { Errors, FormState } from './LetterForm';

type Blank = (typeof SHEET_BLANKS)[number];

interface Props {
  template: string;
  form: FormState;
  errors: Errors;
  onChange: (changes: Partial<FormState>) => void;
  signaturePad: ComponentChildren;
  companyNames: string[];
}

const LABELS: Record<Exclude<Blank, 'id_number'>, string> = {
  city: 'Ciudad',
  company_name: 'Nombre de la empresa',
  full_name: 'Nombres y apellidos completos',
  notification_address: 'Correo o dirección para notificaciones',
};

const PLACEHOLDERS: Record<Exclude<Blank, 'id_number'>, string> = {
  city: 'tu ciudad',
  company_name: 'nombre de la empresa',
  full_name: 'tus nombres y apellidos',
  notification_address: 'tu correo o dirección',
};

const DATA_LABEL = 'Descripción de los datos (opcional)';
const DATE_LABEL = 'Fecha de la carta';
const REQUEST_LABEL = 'Qué pides';
const BLANK_PADDING = 3;
const CITY_LIST = 'cities';
const COMPANY_LIST = 'companies';

function blanksLeft(form: FormState): string {
  const left = SHEET_BLANKS.filter((key) => !form[key].trim()).length;
  if (left === 0) return 'Tu carta está completa';
  return left === 1 ? 'Falta 1 espacio' : `Faltan ${left} espacios`;
}

/** The company letter itself, with its blanks filled in place. */
export default function LetterSheet({
  template,
  form,
  errors,
  onChange,
  signaturePad,
  companyNames,
}: Props) {
  const [describing, setDescribing] = useState(false);
  const [editingRequest, setEditingRequest] = useState(false);
  const [signing, setSigning] = useState(false);
  const isCedula = form.id_type === 'cedula';
  const value = (event: Event) => (event.currentTarget as HTMLInputElement).value;

  const errorFor = (key: keyof FormState) =>
    errors[key] && (
      <span class="error blank-error" id={`e-${key}`}>
        {errors[key]}
      </span>
    );

  const input = (key: keyof FormState, label: string, placeholder: string, props = {}) => (
    <>
      <input
        id={`f-${key}`}
        class="blank"
        type="text"
        aria-label={label}
        placeholder={placeholder}
        size={Math.max(placeholder.length, String(form[key]).length) + BLANK_PADDING}
        value={form[key] as string}
        onInput={(event) => onChange({ [key]: value(event) })}
        aria-invalid={errors[key] ? 'true' : undefined}
        aria-describedby={errors[key] ? `e-${key}` : undefined}
        {...props}
      />
      {errorFor(key)}
    </>
  );

  const suggested = (key: Exclude<Blank, 'id_number'>, list: string, options: string[]) => (
    <>
      {input(key, LABELS[key], PLACEHOLDERS[key], { list, autocomplete: 'off' })}
      <datalist id={list}>
        {options.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
    </>
  );

  const blank = (key: Blank) =>
    key === 'id_number' ? (
      <>
        {input(
          key,
          isCedula ? 'Número de cédula' : 'Número de pasaporte',
          isCedula ? '10 dígitos' : 'número',
          {
            inputMode: isCedula ? 'numeric' : 'text',
            maxLength: isCedula ? CEDULA_LENGTH : undefined,
          },
        )}{' '}
        <button
          type="button"
          class="inline-link"
          onClick={() => onChange({ id_type: isCedula ? 'passport' : 'cedula' })}
        >
          {isCedula ? '¿Usas pasaporte?' : '¿Usas cédula?'}
        </button>
      </>
    ) : key === 'city' ? (
      suggested(key, CITY_LIST, cityData.cities)
    ) : key === 'company_name' ? (
      suggested(key, COMPANY_LIST, companyNames)
    ) : (
      input(key, LABELS[key], PLACEHOLDERS[key])
    );

  const request = () => (
    <>
      {editingRequest ? (
        <textarea
          id="f-request"
          class="sheet-request"
          aria-label={REQUEST_LABEL}
          value={form.request}
          autoFocus
          onInput={(event) => onChange({ request: value(event) })}
          onBlur={() => setEditingRequest(false)}
          aria-invalid={errors.request ? 'true' : undefined}
          aria-describedby={errors.request ? 'e-request' : undefined}
        />
      ) : (
        <span class="sheet-request">
          {form.request}
          <button type="button" class="inline-link" onClick={() => setEditingRequest(true)}>
            Cambiar lo que pides
          </button>
        </span>
      )}
      {errorFor('request')}
      {!describing && (
        <button type="button" class="add-chip" onClick={() => setDescribing(true)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Decir qué datos son (ayuda a encontrarlos)
        </button>
      )}
    </>
  );

  const date = () => (
    <>
      <input
        id="f-date"
        class="blank"
        type="date"
        aria-label={DATE_LABEL}
        value={form.date}
        onInput={(event) => onChange({ date: value(event) })}
        aria-invalid={errors.date ? 'true' : undefined}
        aria-describedby={errors.date ? 'e-date' : undefined}
      />
      {errorFor('date')}
    </>
  );

  const seen = new Set<string>();
  const part = (key: string) => {
    const first = !seen.has(key);
    seen.add(key);
    if ((SHEET_BLANKS as readonly string[]).includes(key)) {
      return first ? blank(key as Blank) : form[key as Blank].trim();
    }
    if (key === 'request') return request();
    if (key === 'date') return date();
    if (key === 'signature')
      return signing ? (
        <span class="sign">{signaturePad}</span>
      ) : (
        <button
          type="button"
          class="sign-box"
          aria-label="Firmar la carta (opcional)"
          onClick={() => setSigning(true)}
        >
          firma aquí (opcional)
        </button>
      );
    if (key === 'data_description')
      return input(key, DATA_LABEL, 'por ejemplo, tu número de cliente', { autoFocus: true });
    return null;
  };

  const parts = templateParts(template, (key) =>
    key === 'data_description' ? describing : Boolean(String(form[key as keyof FormState] ?? '')),
  );

  return (
    <>
      <div class="sheet-status">
        <span class="sheet-count" aria-live="polite">
          {blanksLeft(form)}
        </span>
        <span class="hand" aria-hidden="true">
          llena lo <mark>amarillo</mark> ↓
        </span>
      </div>
      <div class="sheet" data-testid="letter-sheet">
        {parts.map((item, index) =>
          'text' in item ? item.text : <span key={index}>{part(item.key)}</span>,
        )}
      </div>
    </>
  );
}
