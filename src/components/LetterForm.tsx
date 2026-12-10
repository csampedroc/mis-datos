import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { track } from '../lib/analytics';
import { isValidId, type IdType } from '../lib/cedula';
import { formatLongDate, todayIso } from '../lib/dates';
import { buildMailto, SIGNATURE_MARK } from '../lib/letter';
import { takePrefill } from '../lib/prefill';
import type { RightId } from '../lib/rights';
import { fillTemplate } from '../lib/template';
import LetterSheet from './LetterSheet';
import SignaturePad from './SignaturePad';
import { downloadBlob, MIME } from './files';

const loadPdf = () => import('../lib/pdf');


export const ISSUES = {
  late: 'La empresa no respondió dentro del plazo.',
  denied: 'La empresa negó mi solicitud.',
  unsatisfactory: 'La respuesta de la empresa no atiende lo que pedí.',
} as const;

const STEPS = [
  { title: 'Qué pasó', keys: ['right', 'request_date', 'issue'] },
  {
    title: 'Tus datos',
    keys: [
      'full_name',
      'id_number',
      'applicant_email',
      'applicant_phone',
      'applicant_address',
      'notification_address',
      'city',
    ],
  },
  {
    title: 'La empresa',
    keys: ['company_name', 'company_id', 'company_email', 'company_phone', 'company_address'],
  },
  { title: 'Revisa tu escrito', keys: ['request', 'date'] },
] as const;

const NEXT_LABELS = ['tus datos', 'la empresa', 'revisar'] as const;

interface Props {
  variant: 'company' | 'spdp';
  /** Right the letter exercises; for SPDP complaints the user picks it. */
  rightId?: RightId;
  rightNames: Record<RightId, string>;
  /** "artículo 13" per right, cited in the SPDP complaint. */
  rightArticles?: Record<RightId, string>;
  template: string;
  subject: string;
  defaultRequest: string;
  /** Reglamento art. 14 notice shown after generating a letter to a company. */
  clarificationNotice?: string;
}

const emptyForm = (defaultRequest: string, rightId?: RightId) => ({
  full_name: '',
  id_type: 'cedula' as IdType,
  id_number: '',
  notification_address: '',
  applicant_email: '',
  applicant_phone: '',
  applicant_address: '',
  company_name: '',
  company_id: '',
  company_trade_name: '',
  company_email: '',
  company_phone: '',
  company_address: '',
  data_description: '',
  request: defaultRequest,
  city: '',
  date: todayIso(),
  right: rightId ?? ('' as RightId | ''),
  request_date: '',
  issue: '' as keyof typeof ISSUES | '',
});

export type FormState = ReturnType<typeof emptyForm>;
export type Errors = Partial<Record<keyof FormState, string>>;

function validate(form: FormState, variant: Props['variant']): Errors {
  const errors: Errors = {};
  const required = (key: keyof FormState, message: string) => {
    if (!String(form[key]).trim()) errors[key] = message;
  };
  required('full_name', 'Escribe tus nombres y apellidos completos.');
  if (!isValidId(form.id_type, form.id_number)) {
    errors.id_number =
      form.id_type === 'cedula'
        ? 'La cédula no es válida: revisa los 10 dígitos.'
        : 'Escribe tu número de pasaporte.';
  }
  required('notification_address', 'Escribe un correo o una dirección para recibir la respuesta.');
  required('company_name', 'Escribe el nombre de la empresa.');
  required('request', 'Escribe qué pides.');
  required('city', 'Escribe tu ciudad.');
  required('date', 'Elige la fecha.');
  const isEmail = (value: string) => /^\S+@\S+\.\S+$/.test(value.trim());
  if (form.notification_address.includes('@') && !isEmail(form.notification_address)) {
    errors.notification_address = 'Revisa el correo para notificaciones.';
  }
  if (variant === 'company') {
    if (form.company_email && !isEmail(form.company_email)) {
      errors.company_email = 'Revisa el correo de la empresa.';
    }
  } else {
    if (!isEmail(form.applicant_email)) errors.applicant_email = 'Escribe tu correo electrónico.';
    required('applicant_phone', 'Escribe tu teléfono.');
    required('applicant_address', 'Escribe tu domicilio legal.');
    if (!/^\d{10}(\d{3})?$/.test(form.company_id.trim())) {
      errors.company_id = 'Escribe el RUC (13 dígitos) o la cédula (10 dígitos) de la empresa.';
    }
    if (!isEmail(form.company_email)) errors.company_email = 'Escribe el correo de la empresa.';
    required('company_phone', 'Escribe el teléfono de la empresa.');
    required('company_address', 'Escribe el domicilio legal de la empresa.');
    required('right', 'Elige qué derecho pediste.');
    required('request_date', 'Elige la fecha en que enviaste la solicitud.');
    required('issue', 'Elige qué pasó con tu solicitud.');
  }
  return errors;
}

export default function LetterForm({
  variant,
  rightId,
  rightNames,
  rightArticles,
  template,
  subject,
  defaultRequest,
  clarificationNotice,
}: Props) {
  const [form, setForm] = useState(() => emptyForm(defaultRequest, rightId));
  const [signature, setSignature] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState(false);
  const [status, setStatus] = useState('');
  const [statusIsError, setStatusIsError] = useState(false);
  const [errorRound, setErrorRound] = useState(0);
  const [resetKey, setResetKey] = useState(0);
  const [step, setStep] = useState(0);
  const [moves, setMoves] = useState(0);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const stepBar = useRef<HTMLDivElement>(null);
  const analyticsRight = variant === 'spdp' ? 'spdp' : rightId!;

  useEffect(() => {
    const suggested = variant === 'company' ? takePrefill(rightId!) : null;
    if (suggested) setForm((current) => ({ ...current, request: suggested }));
  }, []);

  const letterFor = (signatureLine: string) =>
    fillTemplate(template, {
      ...form,
      id_number: form.id_number.trim(),
      date: form.date ? formatLongDate(form.date) : '',
      request_date: form.request_date ? formatLongDate(form.request_date) : '',
      right_name: form.right ? rightNames[form.right] : '',
      right_article: form.right ? rightArticles?.[form.right] : '',
      company_response: form.issue && form.issue !== 'late' ? 'yes' : '',
      issue: form.issue ? ISSUES[form.issue] : '',
      signature: signatureLine,
    });
  const letter = useMemo(() => letterFor(''), [form, template]);

  const set = (key: keyof FormState) => (event: Event) =>
    setForm({ ...form, [key]: (event.currentTarget as HTMLInputElement).value });

  useEffect(() => {
    if (errorRound > 0) document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errorRound]);

  const announce = (message: string, isError = false) => {
    setStatus(message);
    setStatusIsError(isError);
  };

  const check = (found: Errors) => {
    setErrors(found);
    if (Object.keys(found).length > 0) {
      announce('Revisa los campos marcados.', true);
      setErrorRound(errorRound + 1);
      return false;
    }
    announce('');
    return true;
  };

  const ready = () => check(validate(form, variant));

  const stepErrors = (index: number) => {
    const all = validate(form, variant);
    const keys: readonly string[] = STEPS[index]!.keys;
    return Object.fromEntries(Object.entries(all).filter(([key]) => keys.includes(key))) as Errors;
  };

  const goTo = (index: number) => {
    setStep(index);
    setMoves(moves + 1);
  };

  useEffect(() => {
    if (moves > 0) stepHeading.current?.focus();
  }, [moves]);

  useEffect(() => {
    stepBar.current?.style.setProperty('--done', String((step + 1) / STEPS.length));
  }, [step]);

  const next = () => {
    if (check(stepErrors(step))) goTo(step + 1);
  };

  const finish = (output: 'pdf' | 'text' | 'share' | 'mailto', message: string) => {
    track('letter_generated', { right: analyticsRight, output });
    announce(message);
    setDone(true);
  };

  const pdfFile = async () => {
    const { buildLetterPdf } = await loadPdf();
    const bytes = await buildLetterPdf(
      letterFor(signature ? SIGNATURE_MARK : ''),
      signature ?? undefined,
    );
    const name = variant === 'spdp' ? 'reclamo-spdp.pdf' : `solicitud-${rightId}.pdf`;
    return new File([bytes as BlobPart], name, { type: MIME.pdf });
  };

  const downloadPdf = async () => {
    if (!ready()) return;
    const file = await pdfFile();
    downloadBlob(file, file.name);
    finish('pdf', 'PDF descargado.');
  };

  const copyText = async () => {
    if (!ready()) return;
    await navigator.clipboard.writeText(letter);
    finish('text', 'Texto copiado. Pégalo en el cuerpo de tu correo.');
  };

  const [canShareFiles, setCanShareFiles] = useState(false);
  useEffect(() => {
    const probe = new File([''], 'x.pdf', { type: MIME.pdf });
    setCanShareFiles(
      typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] }),
    );
  }, []);

  const share = async () => {
    if (!ready()) return;
    const file = await pdfFile();
    try {
      await navigator.share({ files: [file], title: subject });
      finish('share', 'Listo para enviar desde tu app de correo.');
    } catch {
      announce('No se compartió el PDF.', true);
    }
  };

  const openMail = (event: Event) => {
    if (!ready()) return event.preventDefault();
    finish('mailto', 'Se abrió tu correo. Adjunta el PDF y la copia de tu cédula antes de enviar.');
  };

  const clearAll = () => {
    setForm(emptyForm(defaultRequest, rightId));
    setSignature(null);
    setErrors({});
    setDone(false);
    setStep(0);
    announce('Formulario borrado.');
    setResetKey(resetKey + 1);
  };

  const field = (
    key: keyof FormState,
    label: string,
    props: Record<string, unknown> = {},
    hint?: string,
  ) => (
    <div class="field">
      <label for={`f-${key}`}>{label}</label>
      {hint && (
        <p class="hint" id={`h-${key}`}>
          {hint}
        </p>
      )}
      {props['multiline'] ? (
        <textarea
          id={`f-${key}`}
          value={form[key] as string}
          onInput={set(key)}
          aria-invalid={errors[key] ? 'true' : undefined}
          aria-describedby={
            [hint && `h-${key}`, errors[key] && `e-${key}`].filter(Boolean).join(' ') || undefined
          }
        />
      ) : (
        <input
          id={`f-${key}`}
          type="text"
          {...props}
          value={form[key] as string}
          onInput={set(key)}
          aria-invalid={errors[key] ? 'true' : undefined}
          aria-describedby={
            [hint && `h-${key}`, errors[key] && `e-${key}`].filter(Boolean).join(' ') || undefined
          }
        />
      )}
      {errors[key] && (
        <p class="error" id={`e-${key}`}>
          {errors[key]}
        </p>
      )}
    </div>
  );

  const parties = (
    <>
      {field('full_name', 'Nombres y apellidos completos')}
      <fieldset>
        <legend>Documento de identidad</legend>
        {(['cedula', 'passport'] as const).map((type) => (
          <label class="choice" key={type}>
            <input
              type="radio"
              name="id_type"
              value={type}
              checked={form.id_type === type}
              onChange={() => setForm({ ...form, id_type: type })}
            />
            {type === 'cedula' ? 'Cédula' : 'Pasaporte'}
          </label>
        ))}
      </fieldset>
      {field('id_number', form.id_type === 'cedula' ? 'Número de cédula' : 'Número de pasaporte', {
        inputMode: form.id_type === 'cedula' ? 'numeric' : 'text',
      })}
      {field('applicant_email', 'Tu correo electrónico', { type: 'email', inputMode: 'email' })}
      {field('applicant_phone', 'Tu teléfono', { type: 'tel', inputMode: 'tel' })}
      {field('applicant_address', 'Tu domicilio legal')}
      {field(
        'notification_address',
        'Correo o dirección para notificaciones',
        {},
        'Donde quieres recibir la respuesta.',
      )}
      {field('city', 'Ciudad', {}, 'Va al inicio del escrito, junto a la fecha.')}
    </>
  );

  const company = (
    <>
      <p class="step-intro">Sus datos están en su política de privacidad y en sus facturas.</p>
      {field('company_name', 'Razón social o nombre de la empresa')}
      {field(
        'company_id',
        'RUC de la empresa',
        { inputMode: 'numeric' },
        'El Registro Único de Contribuyentes (RUC) aparece en las facturas de la empresa.',
      )}
      {field('company_trade_name', 'Nombre comercial (opcional)')}
      {field('company_email', 'Correo electrónico de la empresa', {
        type: 'email',
        inputMode: 'email',
      })}
      {field('company_phone', 'Teléfono de la empresa', { type: 'tel', inputMode: 'tel' })}
      {field('company_address', 'Domicilio legal de la empresa')}
    </>
  );

  const whatHappened = (
    <>
      <div class="field">
        <label for="f-right">¿Qué derecho pediste?</label>
        <select
          id="f-right"
          value={form.right}
          onChange={set('right')}
          aria-invalid={errors.right ? 'true' : undefined}
          aria-describedby={errors.right ? 'e-right' : undefined}
        >
          <option value="">Elige una opción</option>
          {Object.entries(rightNames).map(([id, name]) => (
            <option value={id} key={id}>
              {`Derecho ${name}`}
            </option>
          ))}
        </select>
        {errors.right && (
          <p class="error" id="e-right">
            {errors.right}
          </p>
        )}
      </div>
      {field('request_date', 'Fecha en que enviaste la solicitud a la empresa', {
        type: 'date',
      })}
      <fieldset>
        <legend>¿Qué pasó con tu solicitud?</legend>
        {Object.entries(ISSUES).map(([key, label]) => (
          <label class="choice" key={key}>
            <input
              type="radio"
              name="issue"
              value={key}
              checked={form.issue === key}
              aria-invalid={errors.issue ? 'true' : undefined}
              onChange={() => setForm({ ...form, issue: key as keyof typeof ISSUES })}
            />
            {label}
          </label>
        ))}
        {errors.issue && <p class="error">{errors.issue}</p>}
      </fieldset>
    </>
  );

  const review = (
    <>
      {field(
        'data_description',
        'Descripción de los datos (opcional)',
        { multiline: true },
        'Por ejemplo: número de cliente, teléfono desde el que te llaman o cualquier dato que ayude a encontrarlos.',
      )}
      {field('request', 'Qué pides', { multiline: true }, 'Puedes editar el texto sugerido.')}
      {field('date', 'Fecha del escrito', { type: 'date' })}
      <div class="letter-preview" aria-live="off" data-testid="letter-preview">
        {letter}
      </div>
      <p class="notice notice-draft" role="note">
        La SPDP recibe los reclamos solo en su canal digital. Copia ahí los datos de este escrito o
        súbelo firmado con tu firma electrónica; si no la tienes, imprímelo, fírmalo a mano,
        escanéalo y súbelo.
      </p>
    </>
  );

  const lastStep = STEPS.length - 1;
  const steps = (
    <section aria-labelledby="step-title">
      <h3 id="step-title" ref={stepHeading} tabIndex={-1}>
        {`Paso ${step + 1} de ${STEPS.length}: ${STEPS[step]!.title.toLowerCase()}`}
      </h3>
      <div class="step-bar" ref={stepBar} aria-hidden="true">
        <span />
      </div>
      {[whatHappened, parties, company, review][step]}
      <div class="step-nav">
        {step > 0 && (
          <button type="button" class="link-button" onClick={() => goTo(step - 1)}>
            Atrás
          </button>
        )}
        {step < lastStep && (
          <button type="button" onClick={next}>
            {`Siguiente: ${NEXT_LABELS[step]}`}
          </button>
        )}
      </div>
    </section>
  );

  const showOutputs = variant === 'company' || step === lastStep;

  return (
    <form
      autocomplete="off"
      onInput={loadPdf}
      onSubmit={(event) => event.preventDefault()}
      noValidate
    >
      {variant === 'company' ? (
        <LetterSheet
          key={resetKey}
          template={template}
          form={form}
          errors={errors}
          onChange={(changes) => setForm({ ...form, ...changes })}
          signaturePad={<SignaturePad key={resetKey} onChange={setSignature} />}
        />
      ) : (
        steps
      )}

      {showOutputs && (
        <div class="actions">
          <button type="button" onClick={downloadPdf}>
            Descargar PDF
          </button>
        </div>
      )}
      {showOutputs && <p class="hint">Revisa la carta antes de enviarla.</p>}
      <p role="status" aria-live="polite" class={statusIsError ? 'error' : 'success'}>
        {status}
      </p>
      <details class="more-outputs" hidden={!showOutputs}>
        <summary>Otras formas de enviarla</summary>
        {variant === 'company' &&
          field(
            'company_email',
            'Correo de protección de datos de la empresa (opcional)',
            { type: 'email', inputMode: 'email' },
            'Búscalo en la política de privacidad de la empresa.',
          )}
        <ul class="output-list">
          <li>
            <button type="button" class="link-button" onClick={copyText}>
              Copiar texto
            </button>
          </li>
          {canShareFiles && (
            <li>
              <button type="button" class="link-button" onClick={share}>
                Compartir el PDF
              </button>
            </li>
          )}
          {variant === 'company' && (
            <li>
              <a href={buildMailto(form.company_email.trim(), subject, letter)} onClick={openMail}>
                Abrir mi correo
              </a>
            </li>
          )}
        </ul>
        {variant === 'company' && (
          <p class="hint">
            Adjunta tú el PDF y la copia de tu cédula: el correo no puede adjuntarlos solo.
          </p>
        )}
      </details>

      {done && variant === 'company' && (
        <div class="card">
          <h2>Antes de enviar</h2>
          <ul class="checklist">
            <li>
              <label class="choice">
                <input type="checkbox" /> Adjunta la copia de tu cédula (
                <a href="/cedula">ponle marca de agua</a>).
              </label>
            </li>
            <li>
              <label class="choice">
                <input type="checkbox" /> Guarda el correo enviado: es tu prueba si necesitas
                reclamar.
              </label>
            </li>
            <li>
              <label class="choice">
                <input type="checkbox" /> Anota la fecha de envío:{' '}
                <a href={`/plazos?derecho=${rightId}&fecha=${form.date}`}>
                  calcula hasta cuándo debe responder
                </a>
                .
              </label>
            </li>
          </ul>
          <h2>Si la empresa te pide aclarar</h2>
          <p>
            {clarificationNotice} <a href="/plazos#aclaracion">Calcula tu plazo para responder</a>.
          </p>
        </div>
      )}

      <div class="actions">
        <button type="button" class="secondary" onClick={clearAll}>
          Borrar todo
        </button>
      </div>
    </form>
  );
}
