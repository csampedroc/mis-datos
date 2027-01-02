import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import cityData from '../data/cities.json' with { type: 'json' };
import { CEDULA_LENGTH } from '../lib/cedula';
import { ACCESS_ON, type RequestOption } from '../lib/letter';
import type { Errors, FormState } from './LetterForm';

interface Props {
  form: FormState;
  errors: Errors;
  onChange: (changes: Partial<FormState>) => void;
  /** The directory company the letter was opened for; without one the person types it. */
  fixedCompany?: string | undefined;
  onChangeCompany: () => void;
  companyNames: string[];
  /** Rectification asks for the wrong data and its correct value instead of a free request. */
  correcting: boolean;
  /** Grounds to pick from; each writes its own request. */
  requestOptions: RequestOption[];
  /** Label of the optional access request; without one the letter asks only its right. */
  accessOption?: string | undefined;
  signaturePad: ComponentChildren;
}

const TEXT = {
  to: 'Para:',
  changeCompany: 'Cambiar empresa',
  company: 'Nombre de la empresa',
  request: 'Qué pides',
  ground: '¿Por qué lo pides?',
  changeRequest: 'Cambiar lo que pides',
  describe: 'Decir qué datos son (ayuda a encontrarlos)',
  description: 'Descripción de los datos (opcional)',
  descriptionHint: 'Por ejemplo, tu número de cliente.',
  wrong: '¿Qué dato está mal?',
  wrongHint: 'Por ejemplo, mi apellido.',
  correct: '¿Cómo debería decir?',
  proof: 'Si tienes un documento que lo pruebe, adjúntalo también.',
  signerTitle: 'Quién firma',
  name: 'Nombres y apellidos completos',
  cedula: 'Número de cédula',
  passport: 'Número de pasaporte',
  usePassport: '¿Usas pasaporte?',
  useCedula: '¿Usas cédula?',
  notification: 'Tu correo, para que te respondan',
  notificationHint: 'Si no tienes correo, escribe tu dirección.',
  addCity: 'Agregar tu ciudad (opcional)',
  city: 'Ciudad (opcional)',
  sign: 'Firmar la carta (opcional)',
} as const;
const CITY_LIST = 'cities';
const COMPANY_LIST = 'companies';

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

/** The few things the letter needs, grouped as the person thinks of them. */
export default function LetterFields({
  form,
  errors,
  onChange,
  fixedCompany,
  onChangeCompany,
  companyNames,
  correcting,
  requestOptions,
  accessOption,
  signaturePad,
}: Props) {
  const [describing, setDescribing] = useState(false);
  const [editingRequest, setEditingRequest] = useState(false);
  const [addingCity, setAddingCity] = useState(false);
  const [signing, setSigning] = useState(false);
  const picksGround = requestOptions.length > 0;
  const choseGround = requestOptions.some(({ request }) => request === form.request);
  const missingGround = picksGround && !form.request && !editingRequest;
  const isCedula = form.id_type === 'cedula';

  const field = (
    key: keyof FormState,
    label: string,
    options: {
      hint?: string;
      inputMode?: 'numeric' | 'text';
      list?: string;
      maxLength?: number | undefined;
      autoFocus?: boolean;
      autocomplete?: string;
    } = {},
  ) => {
    const { hint, ...inputProps } = options;
    const described = [hint && `h-${key}`, errors[key] && `e-${key}`].filter(Boolean).join(' ');
    return (
      <div class="field">
        <label for={`f-${key}`}>{label}</label>
        {hint && (
          <p class="hint" id={`h-${key}`}>
            {hint}
          </p>
        )}
        <input
          id={`f-${key}`}
          type="text"
          value={form[key] as string}
          onInput={(event) => onChange({ [key]: event.currentTarget.value })}
          aria-invalid={errors[key] ? 'true' : undefined}
          aria-describedby={described || undefined}
          {...inputProps}
        />
        {errors[key] && (
          <p class="error" id={`e-${key}`}>
            {errors[key]}
          </p>
        )}
      </div>
    );
  };

  const addChip = (label: string, onClick: () => void) => (
    <button type="button" class="add-chip" onClick={onClick}>
      <PlusIcon />
      {label}
    </button>
  );

  return (
    <>
      <section>
        {fixedCompany ? (
          <p class="letter-to">
            {TEXT.to} <strong>{fixedCompany}</strong>{' '}
            <button type="button" class="inline-link" onClick={onChangeCompany}>
              {TEXT.changeCompany}
            </button>
          </p>
        ) : (
          <>
            {field('company_name', TEXT.company, { list: COMPANY_LIST, autocomplete: 'off' })}
            <datalist id={COMPANY_LIST}>
              {companyNames.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </>
        )}
        <h2 id="request-title">{TEXT.request}</h2>
        {picksGround && (
          <fieldset
            role="radiogroup"
            tabIndex={-1}
            aria-invalid={missingGround && errors.request ? 'true' : undefined}
            aria-describedby={missingGround && errors.request ? 'e-ground' : undefined}
          >
            <legend>{TEXT.ground}</legend>
            {requestOptions.map(({ label, request }) => (
              <label class="choice" key={label}>
                <input
                  type="radio"
                  name="ground"
                  checked={form.request === request}
                  onChange={() => onChange({ request })}
                />
                {label}
              </label>
            ))}
            {missingGround && errors.request && (
              <p class="error" id="e-ground">
                {errors.request}
              </p>
            )}
          </fieldset>
        )}
        {correcting ? (
          <>
            {field('wrong_data', TEXT.wrong, { hint: TEXT.wrongHint })}
            {field('correct_data', TEXT.correct)}
            <p class="hint">{TEXT.proof}</p>
          </>
        ) : missingGround ? null : editingRequest || (errors.request && !choseGround) ? (
          <div class="field">
            <label for="f-request">{TEXT.request}</label>
            <textarea
              id="f-request"
              value={form.request}
              autoFocus
              onInput={(event) => onChange({ request: event.currentTarget.value })}
              onBlur={() => setEditingRequest(false)}
              aria-invalid={errors.request ? 'true' : undefined}
              aria-describedby={errors.request ? 'e-request' : undefined}
            />
            {errors.request && (
              <p class="error" id="e-request">
                {errors.request}
              </p>
            )}
          </div>
        ) : (
          <p class="request-text">
            {form.request}{' '}
            <button type="button" class="inline-link" onClick={() => setEditingRequest(true)}>
              {TEXT.changeRequest}
            </button>
          </p>
        )}
        {accessOption && (
          <label class="choice">
            <input
              type="checkbox"
              checked={form.access === ACCESS_ON}
              onChange={(event) =>
                onChange({ access: event.currentTarget.checked ? ACCESS_ON : '' })
              }
            />{' '}
            {accessOption}
          </label>
        )}
        {!correcting &&
          (describing
            ? field('data_description', TEXT.description, {
                hint: TEXT.descriptionHint,
                autoFocus: true,
              })
            : addChip(TEXT.describe, () => setDescribing(true)))}
      </section>

      <section>
        <h2 id="signer-title">{TEXT.signerTitle}</h2>
        {field('full_name', TEXT.name, { autocomplete: 'name' })}
        {field('id_number', isCedula ? TEXT.cedula : TEXT.passport, {
          inputMode: isCedula ? 'numeric' : 'text',
          maxLength: isCedula ? CEDULA_LENGTH : undefined,
        })}
        <button
          type="button"
          class="inline-link"
          onClick={() => onChange({ id_type: isCedula ? 'passport' : 'cedula' })}
        >
          {isCedula ? TEXT.usePassport : TEXT.useCedula}
        </button>
        {field('notification_address', TEXT.notification, {
          hint: TEXT.notificationHint,
          autocomplete: 'email',
        })}
        {addingCity ? (
          <>
            {field('city', TEXT.city, { list: CITY_LIST, autocomplete: 'off', autoFocus: true })}
            <datalist id={CITY_LIST}>
              {cityData.cities.map((city) => (
                <option key={city} value={city} />
              ))}
            </datalist>
          </>
        ) : (
          addChip(TEXT.addCity, () => setAddingCity(true))
        )}
        {signing ? (
          <div class="sign">{signaturePad}</div>
        ) : (
          addChip(TEXT.sign, () => setSigning(true))
        )}
      </section>
    </>
  );
}
