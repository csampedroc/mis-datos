import { useState } from 'preact/hooks';
import calendarIcon from '../assets/icons/calendar-plus.svg?raw';
import { track } from '../lib/analytics';
import { formatLongDate, todayIso } from '../lib/dates';
import { missingHolidayYears, type DeadlineRule } from '../lib/deadlines';
import { buildIcs } from '../lib/ics';
import {
  evaluateResponse,
  findDateError,
  type DateError,
  type RuleOutcome,
} from '../lib/response-rules';
import { downloadBlob, MIME } from './files';
import HolidayNotice from './HolidayNotice';
import Icon from './Icon';

interface Props {
  rights: {
    id: string;
    title: string;
    rule: (DeadlineRule & { source: string; note?: string | undefined }) | null;
  }[];
  clarification: { business_days: number; company_business_days: number; source: string };
  holidays: string[];
  /** Years whose official holidays are loaded. */
  loadedHolidayYears: string[];
}

const latest = (dates: (string | null | undefined)[]) =>
  dates
    .filter((date): date is string => Boolean(date))
    .sort()
    .at(-1)!;

export default function ResponseChecker({
  rights,
  clarification,
  holidays,
  loadedHolidayYears,
}: Props) {
  const [rightId, setRightId] = useState(rights[0]!.id);
  const [sentOn, setSentOn] = useState('');
  const [responded, setResponded] = useState(false);
  const [respondedOn, setRespondedOn] = useState('');
  const [asksClarification, setAsksClarification] = useState(false);
  const [secondClarification, setSecondClarification] = useState(false);
  const [company, setCompany] = useState('');
  const [error, setError] = useState<DateError | null>(null);
  const [checkedOn, setCheckedOn] = useState('');
  const [outcome, setOutcome] = useState<RuleOutcome | null>(null);
  const right = rights.find((r) => r.id === rightId)!;

  const edit = <T,>(set: (value: T) => void, value: T) => {
    set(value);
    setOutcome(null);
    setError(null);
  };

  const check = (event: Event) => {
    event.preventDefault();
    const today = todayIso();
    const answeredOn = responded ? respondedOn : null;
    const invalid = findDateError({ sentOn, respondedOn: answeredOn }, today);
    setError(invalid);
    if (invalid) return setOutcome(null);
    setCheckedOn(today);
    setOutcome(
      evaluateResponse(
        {
          sentOn,
          respondedOn: answeredOn,
          asksClarification: responded && asksClarification,
          secondClarification: responded && asksClarification && secondClarification,
        },
        {
          answer: right.rule,
          companyClarificationDays: clarification.company_business_days,
          personClarificationDays: clarification.business_days,
          holidays,
        },
        today,
      ),
    );
    track('response_checked');
  };

  const downloadIcs = () => {
    if (!outcome?.clarifyBy) return;
    const ics = buildIcs({
      date: outcome.clarifyBy,
      company,
      kind: 'clarification',
      uid: `${crypto.randomUUID()}@misdatos.ec`,
      now: new Date(),
    });
    downloadBlob(new Blob([ics], { type: MIME.ics }), 'aclaracion.ics');
    track('ics_downloaded');
  };

  const pendingYears = outcome
    ? missingHolidayYears(
        sentOn,
        latest([
          sentOn,
          outcome.answerDeadline?.prudent,
          outcome.companyLimit,
          outcome.clarifyBy,
          responded ? respondedOn : null,
        ]),
        loadedHolidayYears,
      )
    : [];

  const errorProps = (field: 'sentOn' | 'respondedOn') =>
    error?.field === field
      ? { 'aria-invalid': 'true' as const, 'aria-describedby': `r-${field}-error` }
      : {};

  const errorText = (field: 'sentOn' | 'respondedOn') =>
    error?.field === field && (
      <p class="error" id={`r-${field}-error`} role="alert">
        {error.text}
      </p>
    );

  return (
    <form onSubmit={check} noValidate>
      <div class="field">
        <label for="r-right">Derecho que pediste</label>
        <select
          id="r-right"
          value={rightId}
          onChange={(e) => edit(setRightId, e.currentTarget.value)}
        >
          {rights.map((r) => (
            <option value={r.id} key={r.id}>
              {r.title}
            </option>
          ))}
        </select>
      </div>
      <div class="field">
        <label for="r-sentOn">Fecha en que enviaste la solicitud</label>
        <input
          id="r-sentOn"
          type="date"
          value={sentOn}
          onInput={(e) => edit(setSentOn, e.currentTarget.value)}
          {...errorProps('sentOn')}
        />
        {errorText('sentOn')}
      </div>
      <label class="choice">
        <input
          type="checkbox"
          checked={responded}
          onChange={(e) => edit(setResponded, e.currentTarget.checked)}
        />{' '}
        La empresa ya respondió
      </label>
      {responded && (
        <>
          <div class="field">
            <label for="r-respondedOn">Fecha de la respuesta</label>
            <input
              id="r-respondedOn"
              type="date"
              value={respondedOn}
              onInput={(e) => edit(setRespondedOn, e.currentTarget.value)}
              {...errorProps('respondedOn')}
            />
            {errorText('respondedOn')}
          </div>
          <label class="choice">
            <input
              type="checkbox"
              checked={asksClarification}
              onChange={(e) => edit(setAsksClarification, e.currentTarget.checked)}
            />{' '}
            En su respuesta me pidió aclarar o completar la solicitud
          </label>
          {asksClarification && (
            <label class="choice">
              <input
                type="checkbox"
                checked={secondClarification}
                onChange={(e) => edit(setSecondClarification, e.currentTarget.checked)}
              />{' '}
              Ya me había pedido aclarar antes
            </label>
          )}
        </>
      )}
      <button type="submit">Revisar las fechas</button>

      <div aria-live="polite">
        {outcome && (
          <div class="card">
            <Findings
              outcome={outcome}
              right={right}
              clarification={clarification}
              pastEarliest={
                !responded &&
                Boolean(outcome.answerDeadline && checkedOn > outcome.answerDeadline.earliest)
              }
            />
            <HolidayNotice years={pendingYears} />
            {outcome.clarifyBy && (
              <>
                <div class="field">
                  <label for="r-company">Empresa que te pidió aclarar (opcional)</label>
                  <input
                    id="r-company"
                    type="text"
                    autocomplete="off"
                    value={company}
                    onInput={(e) => setCompany(e.currentTarget.value)}
                  />
                </div>
                <button type="button" onClick={downloadIcs}>
                  <Icon svg={calendarIcon} />
                  Añadir mi plazo al calendario (.ics)
                </button>
                <p class="hint">El aviso llega un día antes de que venza tu plazo.</p>
              </>
            )}
          </div>
        )}
      </div>
    </form>
  );
}

function Findings({
  outcome,
  right,
  clarification,
  pastEarliest,
}: {
  outcome: RuleOutcome;
  right: Props['rights'][number];
  clarification: Props['clarification'];
  pastEarliest: boolean;
}) {
  const { flags, answerDeadline, companyLimit, clarifyBy } = outcome;
  return (
    <>
      {flags.includes('no_response') && answerDeadline && (
        <p>
          El plazo terminó el {formatLongDate(answerDeadline.prudent)}, aun contándolo de la forma
          más larga, y la empresa no respondió. Puedes ir directo a la SPDP con tu solicitud y la
          prueba de envío. <a href="/reclamar">Cómo reclamar</a>.
        </p>
      )}
      {flags.includes('late') && answerDeadline && (
        <p>
          La respuesta llegó fuera del plazo en al menos una de sus lecturas. {right.rule?.note} La
          empresa podría estar en falta desde el {formatLongDate(answerDeadline.earliest)}. Contado
          de la forma más larga, el plazo termina el {formatLongDate(answerDeadline.prudent)}.
        </p>
      )}
      {flags.includes('late_clarification') && companyLimit && (
        <p>
          La aclaración se pidió fuera del término de {clarification.source}: la empresa tenía hasta
          el {formatLongDate(companyLimit)} ({clarification.company_business_days} días hábiles).
        </p>
      )}
      {flags.includes('second_clarification') && (
        <p>El Reglamento permite pedir aclaración una sola vez ({clarification.source}).</p>
      )}
      {flags.includes('clarification_deadline') && clarifyBy && (
        <p class="prudent">
          Tienes hasta el {formatLongDate(clarifyBy)} para aclarar o completar tu solicitud (
          {clarification.source}).
        </p>
      )}
      {flags.length === 0 && <p>{calmMessage(outcome, right, pastEarliest)}</p>}
    </>
  );
}

function calmMessage(
  { answerDeadline }: RuleOutcome,
  right: Props['rights'][number],
  pastEarliest: boolean,
) {
  if (!answerDeadline || !right.rule)
    return 'El artículo que regula este derecho no fija un plazo de respuesta.';
  if (pastEarliest)
    return `${right.rule.note} La empresa podría estar en falta desde el ${formatLongDate(answerDeadline.earliest)}. Antes de reclamar, espera hasta el ${formatLongDate(answerDeadline.prudent)}.`;
  return `Según las fechas, no hay atraso (${right.rule.source}). Contado de la forma más larga, el plazo termina el ${formatLongDate(answerDeadline.prudent)}.`;
}
