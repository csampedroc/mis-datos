import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { formatLongDate } from '../lib/dates';
import { SHEET_BLANKS } from '../lib/letter';
import { templateParts } from '../lib/template';
import type { Errors, FormState } from './LetterForm';

type Blank = (typeof SHEET_BLANKS)[number];

interface Props {
  template: string;
  form: FormState;
  errors: Errors;
  onChange: (changes: Partial<FormState>) => void;
  signaturePad: ComponentChildren;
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
const BLANK_PADDING = 1;

function blanksLeft(form: FormState): string {
  const left = SHEET_BLANKS.filter((key) => !form[key].trim()).length;
  if (left === 0) return 'Tu carta está completa';
  return left === 1 ? 'Falta 1 espacio' : `Faltan ${left} espacios`;
}

/** The company letter itself, with its blanks filled in place. */
export default function LetterSheet({ template, form, errors, onChange, signaturePad }: Props) {
  const [describing, setDescribing] = useState(false);
  const [editingRequest, setEditingRequest] = useState(false);
  const [editingDate, setEditingDate] = useState(false);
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

  const blank = (key: Blank) =>
    key === 'id_number' ? (
      <>
        {input(
          key,
          isCedula ? 'Número de cédula' : 'Número de pasaporte',
          isCedula ? '10 dígitos' : 'número',
          { inputMode: isCedula ? 'numeric' : 'text' },
        )}{' '}
        <button
          type="button"
          class="inline-link"
          onClick={() => onChange({ id_type: isCedula ? 'passport' : 'cedula' })}
        >
          {isCedula ? '¿Usas pasaporte?' : '¿Usas cédula?'}
        </button>
      </>
    ) : (
      input(key, LABELS[key], PLACEHOLDERS[key])
    );

  const done = (label: string, close: () => void) => (
    <button
      type="button"
      class="inline-link"
      aria-label={`Listo: ${label.toLowerCase()}`}
      onClick={close}
    >
      listo
    </button>
  );

  const request = () => (
    <>
      {editingRequest ? (
        <textarea
          id="f-request"
          class="sheet-request"
          aria-label={REQUEST_LABEL}
          value={form.request}
          onInput={(event) => onChange({ request: value(event) })}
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
      {editingRequest && done(REQUEST_LABEL, () => setEditingRequest(false))}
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

  const date = () =>
    editingDate ? (
      <>
        <input
          id="f-date"
          class="blank"
          type="date"
          aria-label={DATE_LABEL}
          value={form.date}
          onInput={(event) => onChange({ date: value(event) })}
          aria-invalid={errors.date ? 'true' : undefined}
        />{' '}
        {done(DATE_LABEL, () => setEditingDate(false))}
        {errorFor('date')}
      </>
    ) : (
      <>
        {form.date && formatLongDate(form.date)}{' '}
        <button
          type="button"
          class="inline-link"
          aria-label="Cambiar la fecha"
          onClick={() => setEditingDate(true)}
        >
          cambiar
        </button>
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
