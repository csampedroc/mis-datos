import { useEffect, useMemo, useState } from 'preact/hooks';
import downloadIcon from '../assets/icons/download.svg?raw';
import copyIcon from '../assets/icons/copy.svg?raw';
import mailIcon from '../assets/icons/mail.svg?raw';
import shareIcon from '../assets/icons/share-2.svg?raw';
import { track } from '../lib/analytics';
import type { DirectoryEntry } from '../lib/companies';
import { isValidId, type IdType } from '../lib/cedula';
import { formatLongDate, todayIso } from '../lib/dates';
import { findByName } from '../lib/directory';
import { buildMailto, SIGNATURE_MARK } from '../lib/letter';
import { takePrefill } from '../lib/prefill';
import type { RightId } from '../lib/rights';
import { fillTemplate } from '../lib/template';
import LetterSheet from './LetterSheet';
import SignaturePad from './SignaturePad';
import Watermark from './Watermark';
import { downloadBlob, MIME } from './files';
import Icon from './Icon';

const loadPdf = () => import('../lib/pdf');

interface Props {
  rightId: RightId;
  template: string;
  subject: string;
  defaultRequest: string;
  /** Reglamento art. 14 notice shown after generating the letter. */
  clarificationNotice: string;
  companies: DirectoryEntry[];
}

const COMPANY_PARAM = 'empresa';

const emptyForm = (defaultRequest: string) => ({
  full_name: '',
  id_type: 'cedula' as IdType,
  id_number: '',
  notification_address: '',
  company_name: '',
  company_email: '',
  data_description: '',
  request: defaultRequest,
  city: '',
  date: todayIso(),
});

export type FormState = ReturnType<typeof emptyForm>;
export type Errors = Partial<Record<keyof FormState, string>>;

function validate(form: FormState): Errors {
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
  if (form.company_email && !isEmail(form.company_email)) {
    errors.company_email = 'Revisa el correo de la empresa.';
  }
  return errors;
}

/** A directory company whose main channel is an email fills the recipient. */
const withCompany = (state: FormState, company: DirectoryEntry | undefined): FormState =>
  company?.channel.type === 'email' ? { ...state, company_email: company.channel.value } : state;

export default function LetterForm({
  rightId,
  template,
  subject,
  defaultRequest,
  clarificationNotice,
  companies,
}: Props) {
  const [form, setForm] = useState(() => emptyForm(defaultRequest));
  const [signature, setSignature] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState(false);
  const [status, setStatus] = useState('');
  const [statusIsError, setStatusIsError] = useState(false);
  const [errorRound, setErrorRound] = useState(0);
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    const suggested = takePrefill(rightId);
    const slug = new URLSearchParams(location.search).get(COMPANY_PARAM);
    const company = companies.find((entry) => entry.slug === slug);
    setForm((current) =>
      withCompany(
        {
          ...current,
          request: suggested ?? current.request,
          company_name: company?.name ?? current.company_name,
        },
        company,
      ),
    );
  }, []);

  const company = findByName(companies, form.company_name);
  const update = (changes: Partial<FormState>) => {
    const next = { ...form, ...changes };
    setForm(
      changes.company_name === undefined
        ? next
        : withCompany(next, findByName(companies, next.company_name)),
    );
  };

  const letterFor = (signatureLine: string) =>
    fillTemplate(template, {
      ...form,
      id_number: form.id_number.trim(),
      date: form.date ? formatLongDate(form.date) : '',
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

  const ready = () => check(validate(form));

  const finish = (output: 'pdf' | 'text' | 'share' | 'mailto', message: string) => {
    track('letter_generated', { right: rightId, output });
    announce(message);
    setDone(true);
  };

  const pdfFile = async () => {
    const { buildLetterPdf } = await loadPdf();
    const bytes = await buildLetterPdf(
      letterFor(signature ? SIGNATURE_MARK : ''),
      signature ?? undefined,
    );
    return new File([bytes as BlobPart], `solicitud-${rightId}.pdf`, { type: MIME.pdf });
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
    setForm(emptyForm(defaultRequest));
    setSignature(null);
    setErrors({});
    setDone(false);
    announce('Formulario borrado.');
    setResetKey(resetKey + 1);
  };

  return (
    <form
      autocomplete="off"
      onInput={loadPdf}
      onSubmit={(event) => event.preventDefault()}
      noValidate
    >
      <LetterSheet
        key={resetKey}
        template={template}
        form={form}
        errors={errors}
        onChange={update}
        signaturePad={<SignaturePad key={resetKey} onChange={setSignature} />}
        companyNames={companies.map((entry) => entry.name)}
      />
      <section aria-labelledby="download-title">
        <h2 id="download-title">Descarga la carta</h2>
        <p class="hint">Revísala antes de enviarla.</p>
        <div class="actions">
          <button type="button" onClick={downloadPdf}>
            <Icon svg={downloadIcon} />
            Descargar PDF
          </button>
          <button type="button" class="secondary" onClick={clearAll}>
            Borrar solicitud
          </button>
        </div>
        <p role="status" aria-live="polite" class={statusIsError ? 'error' : 'success'}>
          {status}
        </p>
      </section>

      <section class="card" aria-labelledby="cedula-title" id="cedula">
        <h2 id="cedula-title">Prepara la copia de tu cédula</h2>
        <p>
          Envíala junto con la carta: la empresa la necesita para confirmar que eres tú (Reglamento
          General de la LOPDP, art. 13). La marca de agua dice para quién es y hace más difícil que
          alguien la use para otra cosa.
        </p>
        <Watermark letterCompany={form.company_name} />
      </section>

      <section aria-labelledby="send-title">
        <h2 id="send-title">Envíala a la empresa</h2>
        {company?.channel.type === 'web_form' && (
          <p>
            Esta empresa recibe solicitudes por formulario: copia el texto de tu carta y adjunta el
            PDF allí.{' '}
            <a href={company.channel.value} rel="noopener">
              Abrir el formulario de {company.name}
            </a>
          </p>
        )}
        {company && company.requirements.length > 0 && (
          <ul>
            {company.requirements.map((requirement) => (
              <li key={requirement}>{requirement}</li>
            ))}
          </ul>
        )}
        <div class="field">
          <label for="f-company_email">
            Correo de protección de datos de la empresa (opcional)
          </label>
          <p class="hint" id="h-company_email">
            Búscalo en el <a href="/empresas">directorio de empresas</a> o en la política de
            privacidad de la empresa.
          </p>
          <input
            id="f-company_email"
            type="email"
            inputMode="email"
            value={form.company_email}
            onInput={set('company_email')}
            aria-invalid={errors.company_email ? 'true' : undefined}
            aria-describedby={
              errors.company_email ? 'h-company_email e-company_email' : 'h-company_email'
            }
          />
          {errors.company_email && (
            <p class="error" id="e-company_email">
              {errors.company_email}
            </p>
          )}
        </div>
        <ul class="output-list">
          <li>
            <a
              class="button"
              href={buildMailto(form.company_email.trim(), subject, letter)}
              onClick={openMail}
            >
              <Icon svg={mailIcon} />
              Abrir mi correo
            </a>
          </li>
          <li>
            <button type="button" class="secondary" onClick={copyText}>
              <Icon svg={copyIcon} />
              Copiar texto
            </button>
          </li>
          {canShareFiles && (
            <li>
              <button type="button" class="secondary" onClick={share}>
                <Icon svg={shareIcon} />
                Compartir el PDF
              </button>
            </li>
          )}
        </ul>
        <p class="hint">
          Antes de enviar el correo, adjunta el PDF de la carta y la copia de tu cédula.
        </p>
      </section>

      {done && (
        <div class="card">
          <h3>Antes de enviar</h3>
          <ul class="checklist">
            <li>
              <label class="choice">
                <input type="checkbox" /> Adjunta la copia de tu cédula (
                <a href="#cedula">prepárala con marca de agua</a>).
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
          <h3>Si la empresa te pide aclarar</h3>
          <p>
            {clarificationNotice} <a href="/plazos#aclaracion">Calcula tu plazo para responder</a>.
          </p>
          <h3>Cuando la empresa responda</h3>
          <p>
            <a href="/respuesta">Revisa si respondió a tiempo</a> y si pidió aclaración dentro del
            plazo.
          </p>
        </div>
      )}
    </form>
  );
}
