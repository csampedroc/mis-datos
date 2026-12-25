import { useEffect, useRef, useState } from 'preact/hooks';
import calendarIcon from '../assets/icons/calendar-plus.svg?raw';
import shareIcon from '../assets/icons/share-2.svg?raw';
import { track } from '../lib/analytics';
import { formatDayMonth } from '../lib/dates';
import { computeDeadline, type DeadlineRule } from '../lib/deadlines';
import { buildIcs } from '../lib/ics';
import { DONE_TEXT } from '../lib/letter';
import { downloadBlob, MIME } from './files';
import Icon from './Icon';

interface Props {
  company: string;
  sentOn: string;
  rule: DeadlineRule | null;
  holidays: string[];
  clarificationNotice: string;
  /** What the last action asked the person to do, such as attaching the files. */
  notice: string;
  onAnotherCompany: () => void;
  onBack: () => void;
}

const TEXT = {
  lead: 'Le recordaste a una empresa que tus datos son tuyos. Para la mayoría, aquí termina.',
  keep: 'Guarda el correo enviado: es tu prueba si necesitas reclamar.',
  shareTitle: '¿A alguien más le pasa?',
  shareLead: 'Casi nadie sabe que puede pedir esto. Pásale el enlace.',
  share: 'Compartir',
  shareTitleText: '¿Y mis datos?',
  linkCopied: 'Enlace copiado.',
  remindTitle: 'Te ayudamos a recordarlo',
  someCompany: 'La empresa',
  hasUntil: 'tiene hasta el',
  toAnswer: 'para responderte.',
  remindLead: 'Crea un evento en tu calendario y te avisa un día antes.',
  noDeadline: 'La ley no fija un plazo de respuesta para este derecho.',
  calendar: 'Crear el evento en mi calendario',
  another: 'Pedírselo a otra empresa',
  anotherHint: 'Tus datos y tu cédula siguen cargados.',
  notAnsweredTitle: '¿No te responden o se niegan?',
  checkAnswer: 'Revisa la respuesta',
  complain: 'reclama ante la Superintendencia de Protección de Datos',
  clarifyTitle: 'Si la empresa te pide aclarar',
  clarifyLink: 'Revisa hasta cuándo tienes para responder',
  back: 'Volver a la carta',
} as const;
const ICS_NAME = 'plazo.ics';
const DONE_TITLE = 'letter-done-title';

/** The end of the road: what was achieved, a reminder, and passing the word on. */
export default function LetterDone({
  company,
  sentOn,
  rule,
  holidays,
  clarificationNotice,
  notice,
  onAnotherCompany,
  onBack,
}: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [status, setStatus] = useState('');
  const [sent, setSent] = useState(false);
  const deadline = rule && computeDeadline(rule, sentOn, holidays).prudent;
  const name = company.trim() || TEXT.someCompany;

  useEffect(() => heading.current?.focus(), [sent]);

  const confirmSent = () => {
    track('letter_sent');
    setSent(true);
  };

  const shareSite = async () => {
    const url = new URL('/', location.origin).href;
    if (typeof navigator.share === 'function')
      return navigator
        .share({ title: TEXT.shareTitleText, text: TEXT.shareLead, url })
        .catch(() => undefined);
    await navigator.clipboard.writeText(url);
    setStatus(TEXT.linkCopied);
  };

  const addToCalendar = () => {
    if (!deadline) return;
    const ics = buildIcs({
      date: deadline,
      company,
      uid: `${crypto.randomUUID()}@misdatos.ec`,
      now: new Date(),
    });
    downloadBlob(new Blob([ics], { type: MIME.ics }), ICS_NAME);
    track('ics_downloaded');
  };

  return (
    <section class="letter-done" aria-labelledby={DONE_TITLE}>
      <h2 id={DONE_TITLE} ref={heading} tabIndex={-1}>
        {sent ? DONE_TEXT.done : DONE_TEXT.ask}
      </h2>
      {!sent ? (
        <>
          {notice && <p class="success">{notice}</p>}
          <p>{DONE_TEXT.askLead}</p>
          <div class="actions">
            <button type="button" onClick={confirmSent}>
              {DONE_TEXT.yes}
            </button>
            <button type="button" class="secondary" onClick={onBack}>
              {DONE_TEXT.notYet}
            </button>
          </div>
        </>
      ) : (
        <>
          <p>{TEXT.lead}</p>
          <p class="hint">{TEXT.keep}</p>

          <div class="card">
            <h3>{TEXT.shareTitle}</h3>
            <p>{TEXT.shareLead}</p>
            <button type="button" onClick={shareSite}>
              <Icon svg={shareIcon} />
              {TEXT.share}
            </button>
            <p role="status" aria-live="polite" class="success">
              {status}
            </p>
          </div>

          <h3>{TEXT.remindTitle}</h3>
          {deadline ? (
            <>
              <p>
                {name} {TEXT.hasUntil} <strong>{formatDayMonth(deadline)}</strong> {TEXT.toAnswer}{' '}
                {TEXT.remindLead}
              </p>
              <button type="button" class="secondary" onClick={addToCalendar}>
                <Icon svg={calendarIcon} />
                {TEXT.calendar}
              </button>
            </>
          ) : (
            <p>{TEXT.noDeadline}</p>
          )}

          <p class="another">
            <button type="button" class="secondary" onClick={onAnotherCompany}>
              {TEXT.another}
            </button>
            <span class="hint">{TEXT.anotherHint}</span>
          </p>

          <h3>{TEXT.notAnsweredTitle}</h3>
          <p>
            <a href="/respuesta">{TEXT.checkAnswer}</a> o <a href="/reclamar">{TEXT.complain}</a>.
          </p>

          <h3>{TEXT.clarifyTitle}</h3>
          <p>
            {clarificationNotice} <a href="/respuesta">{TEXT.clarifyLink}</a>.
          </p>

          <button type="button" class="inline-link" onClick={onBack}>
            {TEXT.back}
          </button>
        </>
      )}
    </section>
  );
}
