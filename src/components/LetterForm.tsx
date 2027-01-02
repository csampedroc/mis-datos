import { EXTERNAL_LINK } from '../lib/external-link';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import downloadIcon from '../assets/icons/download.svg?raw';
import copyIcon from '../assets/icons/copy.svg?raw';
import mailIcon from '../assets/icons/mail.svg?raw';
import shareIcon from '../assets/icons/share-2.svg?raw';
import { COMBINED_LETTER, track } from '../lib/analytics';
import { COMPANY_PARAM, type DirectoryEntry } from '../lib/companies';
import { isValidId, type IdType } from '../lib/cedula';
import { formatLongDate, todayIso } from '../lib/dates';
import { findByName, recipientFor } from '../lib/directory';
import {
  ACCESS_ON,
  buildMailto,
  correctionRequest,
  hasGap,
  RECIPIENT_TEXT,
  SIGNATURE_MARK,
  type RequestOption,
} from '../lib/letter';
import { takePrefill } from '../lib/prefill';
import type { RightId } from '../lib/rights';
import { fillTemplate } from '../lib/template';
import type { DeadlineRule } from '../lib/deadlines';
import LetterDone from './LetterDone';
import LetterFields from './LetterFields';
import LetterPreview from './LetterPreview';
import SignaturePad from './SignaturePad';
import Watermark from './Watermark';
import { downloadBlob, MIME } from './files';
import Icon from './Icon';

const loadPdf = () => import('../lib/pdf');

interface Props {
  rightId: RightId;
  template: string;
  subject: string;
  /** Optional access paragraph the template offers, with its subject and checkbox label. */
  access?: { subject: string; option: string } | undefined;
  defaultRequest: string;
  /** Grounds to pick from when the law only grants the right in some cases. */
  requestOptions: RequestOption[];
  /** Reglamento art. 14 notice shown after generating the letter. */
  clarificationNotice: string;
  companies: DirectoryEntry[];
  /** The right's response deadline; null when the law sets none. */
  rule: DeadlineRule | null;
  holidays: string[];
}

const CORRECTING_RIGHT: RightId = 'rectificacion';
const PREVIEW_TOGGLE = 'Leer la carta antes de enviarla';
const PREVIEW_TITLE = 'Así va tu carta';
const SEND_TEXT = {
  title: 'Envíala a la empresa',
  webForm:
    'Esta empresa recibe solicitudes por formulario: copia el texto de tu carta y adjunta el PDF allí.',
  openForm: 'Abrir el formulario de',
  share: 'Enviar desde mi correo',
  downloadLetter: 'Descargar la carta',
  openMail: 'Abrir mi correo',
  copyEmail: 'Copiar el correo',
  copyText: 'Copiar el texto de la carta',
  clear: 'Borrar solicitud',
  goesTo: 'Va a',
  withCedula: 'con la carta y tu cédula adjuntas.',
  letterOnly: 'con la carta adjunta.',
  noCedula: 'Falta la copia de tu cédula: la empresa la necesita para confirmar que eres tú.',
  attachByHand:
    '«Abrir mi correo» no puede adjuntar archivos: adjunta la carta y la cédula que descargaste.',
  downloaded: 'Listo, se descargó. Ahora ábrelo en tu correo y adjúntalo.',
  textCopied: 'Texto copiado. Pégalo en el cuerpo de tu correo.',
  emailCopied: 'Correo copiado.',
  shared: 'Listo para enviar desde tu app de correo.',
  notShared: 'No se compartió la carta.',
  mailOpened: 'Se abrió tu correo. Adjunta la carta y la copia de tu cédula antes de enviar.',
  notCopied: 'No se pudo copiar. Selecciona el texto y cópialo a mano.',
  notDownloaded: 'No se pudo preparar la carta. Inténtalo de nuevo.',
} as const;

const emptyForm = (defaultRequest: string, access = '') => ({
  full_name: '',
  id_type: 'cedula' as IdType,
  id_number: '',
  notification_address: '',
  company_name: '',
  company_email: '',
  data_description: '',
  wrong_data: '',
  correct_data: '',
  request: defaultRequest,
  access,
  city: '',
  date: todayIso(),
});

export type FormState = ReturnType<typeof emptyForm>;
export type Errors = Partial<Record<keyof FormState, string>>;

function validate(form: FormState, correcting: boolean, picksGround: boolean): Errors {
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
  if (correcting) {
    required('wrong_data', 'Escribe qué dato está mal.');
    required('correct_data', 'Escribe cómo debería decir.');
  } else {
    required('request', picksGround ? 'Elige por qué lo pides.' : 'Escribe qué pides.');
    if (hasGap(form.request))
      errors.request = 'Completa lo que pides: cambia el texto entre corchetes.';
  }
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

export default function LetterForm({
  rightId,
  template,
  subject,
  access,
  defaultRequest,
  requestOptions,
  clarificationNotice,
  companies,
  rule,
  holidays,
}: Props) {
  const startForm = () => emptyForm(defaultRequest, access ? ACCESS_ON : '');
  const [form, setForm] = useState(startForm);
  const [signature, setSignature] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState(false);
  const [status, setStatus] = useState('');
  const [statusIsError, setStatusIsError] = useState(false);
  const [errorRound, setErrorRound] = useState(0);
  const [resetKey, setResetKey] = useState(0);
  const [fixedCompany, setFixedCompany] = useState<string | undefined>();
  const [suggested, setSuggested] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [buildCedula, setBuildCedula] = useState<(() => Promise<File>) | null>(null);
  const correcting = rightId === CORRECTING_RIGHT && !suggested;

  useEffect(() => {
    const suggested = takePrefill(rightId);
    const slug = new URLSearchParams(location.search).get(COMPANY_PARAM);
    const company = companies.find((entry) => entry.slug === slug);
    setSuggested(suggested !== null);
    setFixedCompany(company?.name);
    setForm((current) => {
      const next = { ...current, request: suggested ?? current.request };
      return company ? rename(next, company.name) : next;
    });
  }, []);

  const rename = (state: FormState, companyName: string): FormState => ({
    ...state,
    company_name: companyName,
    company_email: recipientFor(companies, state.company_name, companyName, state.company_email),
  });

  const company = findByName(companies, form.company_name);
  const takesForm = company?.channel.type === 'web_form';
  const listedEmail = company?.channel.type === 'email';
  const fromDirectory = listedEmail && form.company_email === company.channel.value;
  const update = ({ company_name, ...changes }: Partial<FormState>) => {
    const next = { ...form, ...changes };
    setForm(company_name === undefined ? next : rename(next, company_name));
  };

  const values = {
    ...form,
    request: correcting
      ? correctionRequest(defaultRequest, form.wrong_data, form.correct_data)
      : form.request,
    id_number: form.id_number.trim(),
    date: form.date ? formatLongDate(form.date) : '',
  };
  const letterFor = (signatureLine: string) =>
    fillTemplate(template, { ...values, signature: signatureLine });
  const letter = useMemo(() => letterFor(''), [form, template, correcting]);
  const letterSubject = access && form.access ? access.subject : subject;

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

  const ready = () => check(validate(form, correcting, requestOptions.length > 0));

  const orAnnounce = async (action: () => Promise<void>, failure: string) => {
    try {
      await action();
    } catch {
      announce(failure, true);
    }
  };

  const finish = (output: 'pdf' | 'text' | 'share' | 'mailto', message: string) => {
    track('letter_generated', { right: form.access ? COMBINED_LETTER : rightId, output });
    announce(message);
    setDone(true);
  };

  const attachments = async () => {
    const letterPdf = await pdfFile();
    return buildCedula ? [letterPdf, await buildCedula()] : [letterPdf];
  };

  const pdfFile = async () => {
    const { buildLetterPdf } = await loadPdf();
    const bytes = await buildLetterPdf(
      letterFor(signature ? SIGNATURE_MARK : ''),
      signature ?? undefined,
    );
    return new File([bytes as BlobPart], `solicitud-${rightId}.pdf`, { type: MIME.pdf });
  };

  const downloadLetter = async () => {
    if (!ready()) return;
    await orAnnounce(async () => {
      const file = await pdfFile();
      downloadBlob(file, file.name);
      finish('pdf', SEND_TEXT.downloaded);
    }, SEND_TEXT.notDownloaded);
  };

  const copyText = async () => {
    if (!ready()) return;
    await orAnnounce(async () => {
      await navigator.clipboard.writeText(letter);
      finish('text', SEND_TEXT.textCopied);
    }, SEND_TEXT.notCopied);
  };

  const copyEmail = () =>
    orAnnounce(async () => {
      await navigator.clipboard.writeText(form.company_email.trim());
      announce(SEND_TEXT.emailCopied);
    }, SEND_TEXT.notCopied);

  const [canShareFiles, setCanShareFiles] = useState(false);
  useEffect(() => {
    const probe = new File([''], 'x.pdf', { type: MIME.pdf });
    setCanShareFiles(
      typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] }),
    );
  }, []);

  const prepared = useRef<Promise<File[]> | null>(null);
  const prepare = () => {
    prepared.current ??= attachments();
  };

  const share = async () => {
    const files = prepared.current;
    prepared.current = null;
    if (!ready()) return;
    await orAnnounce(async () => {
      await navigator.share({
        files: await (files ?? attachments()),
        title: letterSubject,
        text: letter,
      });
      finish('share', SEND_TEXT.shared);
    }, SEND_TEXT.notShared);
  };

  const openMail = (event: Event) => {
    if (!ready()) return event.preventDefault();
    finish('mailto', SEND_TEXT.mailOpened);
  };

  const forgetCompany = () => {
    setForm({ ...form, company_name: '', company_email: '' });
    setFixedCompany(undefined);
    history.replaceState(null, '', location.pathname);
  };

  const anotherCompany = () => {
    forgetCompany();
    setDone(false);
    announce('');
    scrollTo(0, 0);
  };

  const clearAll = () => {
    forgetCompany();
    setForm(startForm());
    setSignature(null);
    setSuggested(false);
    setBuildCedula(null);
    setErrors({});
    setDone(false);
    announce('Formulario borrado.');
    setResetKey(resetKey + 1);
  };

  return (
    <form
      class="letter-layout"
      autocomplete="off"
      onInput={loadPdf}
      onSubmit={(event) => event.preventDefault()}
      noValidate
    >
      {done && (
        <LetterDone
          company={form.company_name}
          sentOn={form.date}
          rule={rule}
          holidays={holidays}
          clarificationNotice={clarificationNotice}
          notice={status}
          onAnotherCompany={anotherCompany}
          onBack={() => setDone(false)}
        />
      )}
      <div class="letter-steps" hidden={done}>
        <LetterFields
          key={resetKey}
          form={form}
          errors={errors}
          onChange={update}
          fixedCompany={fixedCompany}
          onChangeCompany={forgetCompany}
          companyNames={companies.map((entry) => entry.name)}
          correcting={correcting}
          requestOptions={requestOptions}
          accessOption={access?.option}
          signaturePad={<SignaturePad key={resetKey} onChange={setSignature} />}
        />
        <section class="card" aria-labelledby="cedula-title" id="cedula">
          <h2 id="cedula-title">Tu cédula</h2>
          <p>
            Envíala junto con la carta: la empresa la necesita para confirmar que eres tú
            (Reglamento General de la LOPDP, art. 13). La marca de agua dice para quién es y hace
            más difícil que alguien la use para otra cosa.
          </p>
          <Watermark
            key={resetKey}
            letterCompany={form.company_name}
            onCedula={(build) => setBuildCedula(() => build)}
          />
        </section>
        <section aria-labelledby="send-title">
          <h2 id="send-title">{SEND_TEXT.title}</h2>
          {company?.channel.type === 'web_form' && (
            <p>
              {SEND_TEXT.webForm}{' '}
              <a href={company.channel.value} {...EXTERNAL_LINK}>
                {SEND_TEXT.openForm} {company.name}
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
          {!takesForm && (
            <div class="field">
              <label for="f-company_email">
                {listedEmail ? RECIPIENT_TEXT.listedLabel : RECIPIENT_TEXT.unlistedLabel}
              </label>
              <p class="hint" id="h-company_email">
                {fromDirectory ? RECIPIENT_TEXT.listedHint : RECIPIENT_TEXT.unlistedHint}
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
          )}
          {form.company_email.trim() && (
            <p>
              {SEND_TEXT.goesTo} <strong>{form.company_email.trim()}</strong>{' '}
              {buildCedula ? SEND_TEXT.withCedula : SEND_TEXT.letterOnly}{' '}
              <button type="button" class="inline-link" onClick={copyEmail}>
                {SEND_TEXT.copyEmail}
              </button>
            </p>
          )}
          {!buildCedula && <p class="hint">{SEND_TEXT.noCedula}</p>}
          <ul class="output-list">
            {canShareFiles && (
              <li>
                <button type="button" class="secondary" onClick={downloadLetter}>
                  <Icon svg={downloadIcon} />
                  {SEND_TEXT.downloadLetter}
                </button>
              </li>
            )}
            <li>
              <a
                class="button button-secondary"
                href={buildMailto(form.company_email.trim(), letterSubject, letter)}
                onClick={openMail}
              >
                <Icon svg={mailIcon} />
                {SEND_TEXT.openMail}
              </a>
            </li>
            <li>
              <button type="button" class="secondary" onClick={copyText}>
                <Icon svg={copyIcon} />
                {SEND_TEXT.copyText}
              </button>
            </li>
          </ul>
          <p class="hint">{SEND_TEXT.attachByHand}</p>
          <button type="button" class="inline-link" onClick={clearAll}>
            {SEND_TEXT.clear}
          </button>
        </section>
        <div class="send-bar">
          {canShareFiles ? (
            <button type="button" onPointerDown={prepare} onClick={share}>
              <Icon svg={shareIcon} />
              {SEND_TEXT.share}
            </button>
          ) : (
            <button type="button" onClick={downloadLetter}>
              <Icon svg={downloadIcon} />
              {SEND_TEXT.downloadLetter}
            </button>
          )}
          <p role="status" aria-live="polite" class={statusIsError ? 'error' : 'success'}>
            {status}
          </p>
        </div>
      </div>
      <aside
        hidden={done}
        class={previewOpen ? 'letter-preview open' : 'letter-preview'}
        aria-labelledby="preview-title"
      >
        <button
          type="button"
          class="secondary preview-toggle"
          aria-expanded={previewOpen}
          aria-controls="letter-preview-sheet"
          onClick={() => setPreviewOpen(!previewOpen)}
        >
          {PREVIEW_TOGGLE}
        </button>
        <div id="letter-preview-sheet" class="preview-body">
          <h2 id="preview-title">{PREVIEW_TITLE}</h2>
          <LetterPreview template={template} values={values} signature={signature} />
        </div>
      </aside>
    </form>
  );
}
