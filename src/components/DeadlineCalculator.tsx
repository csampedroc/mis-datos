import { useEffect, useState } from 'preact/hooks';
import calendarIcon from '../assets/icons/calendar-plus.svg?raw';
import { track } from '../lib/analytics';
import { formatLongDate, parseIsoDate, todayIso } from '../lib/dates';
import {
  computeDeadline,
  missingHolidayYears,
  type DeadlineResult,
  type DeadlineRule,
} from '../lib/deadlines';
import { buildIcs } from '../lib/ics';
import { downloadBlob, MIME } from './files';
import HolidayNotice from './HolidayNotice';
import Icon from './Icon';
import Month from './Month';

interface Props {
  rights: {
    id: string;
    title: string;
    rule: (DeadlineRule & { label: string; source: string; note?: string | undefined }) | null;
  }[];
  holidays: string[];
  /** Years whose official holidays are loaded. */
  loadedHolidayYears: string[];
}

export default function DeadlineCalculator({ rights, holidays, loadedHolidayYears }: Props) {
  const [rightId, setRightId] = useState(rights[0]!.id);
  const [sentOn, setSentOn] = useState('');
  const [company, setCompany] = useState('');
  const [result, setResult] = useState<DeadlineResult | null>(null);
  const [error, setError] = useState('');
  const right = rights.find((r) => r.id === rightId)!;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('derecho');
    if (fromUrl && rights.some((r) => r.id === fromUrl)) setRightId(fromUrl);
    setSentOn(
      /^\d{4}-\d{2}-\d{2}$/.test(params.get('fecha') ?? '') ? params.get('fecha')! : todayIso(),
    );
  }, []);

  const calculate = (event: Event) => {
    event.preventDefault();
    setResult(null);
    if (!right.rule) return;
    try {
      parseIsoDate(sentOn);
    } catch {
      return setError('Elige una fecha válida.');
    }
    setError('');
    setResult(computeDeadline(right.rule, sentOn, holidays));
    track('deadline_calculated');
  };

  const downloadIcs = () => {
    if (!result) return;
    const ics = buildIcs({
      date: result.prudent,
      company,
      uid: `${crypto.randomUUID()}@misdatos.ec`,
      now: new Date(),
    });
    downloadBlob(new Blob([ics], { type: MIME.ics }), 'plazo.ics');
    track('ics_downloaded');
  };

  const pendingYears = result
    ? missingHolidayYears(sentOn, result.prudent, loadedHolidayYears)
    : [];

  return (
    <form onSubmit={calculate} noValidate>
      <div class="field">
        <label for="d-right">Derecho que pediste</label>
        <select
          id="d-right"
          value={rightId}
          onChange={(e) => (setRightId(e.currentTarget.value), setResult(null))}
        >
          {rights.map((r) => (
            <option value={r.id} key={r.id}>
              {r.title}
            </option>
          ))}
        </select>
      </div>
      <div class="field">
        <label for="d-date">Fecha en que enviaste la solicitud</label>
        <input
          id="d-date"
          type="date"
          value={sentOn}
          onInput={(e) => (setSentOn(e.currentTarget.value), setResult(null))}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? 'd-error' : undefined}
        />
        {error && (
          <p class="error" id="d-error">
            {error}
          </p>
        )}
      </div>

      {right.rule ? (
        <button type="submit">Calcular</button>
      ) : (
        <p class="notice notice-draft" role="note">
          El artículo que regula este derecho no fija un plazo de respuesta.
        </p>
      )}

      <div aria-live="polite">
        {result && right.rule && (
          <div class="card">
            <p>
              Plazo: {right.rule.label} ({right.rule.source}).
            </p>
            <div class="deadline">
              <dl class="result-dates">
                {result.calendar && (
                  <>
                    <dt>Si son {right.rule.calendar_days} días calendario</dt>
                    <dd>{formatLongDate(result.calendar)}</dd>
                  </>
                )}
                <dt>
                  {result.calendar
                    ? `Si son ${right.rule.business_days} días hábiles`
                    : `Días hábiles (${right.rule.business_days})`}
                </dt>
                <dd>{formatLongDate(result.business)}</dd>
                <dt>Antes de reclamar, espera hasta el</dt>
                <dd class="prudent">{formatLongDate(result.prudent)}</dd>
              </dl>
              <Month iso={result.prudent} />
            </div>
            {result.calendar && (
              <p>
                {right.rule.note} La empresa podría estar en falta desde el{' '}
                {formatLongDate(result.earliest)}, pero te sugerimos esperar hasta la fecha más
                tardía para que no te digan que reclamaste antes de tiempo.
              </p>
            )}
            <HolidayNotice years={pendingYears} />
            <p class="hint">
              El Gobierno puede declarar feriados adicionales por decreto. Si hubo alguno en este
              período, la fecha en días hábiles se corre.
            </p>
            <div class="field">
              <label for="d-company">Nombre de la empresa (opcional, para el calendario)</label>
              <input
                id="d-company"
                type="text"
                autocomplete="off"
                value={company}
                onInput={(e) => setCompany(e.currentTarget.value)}
              />
            </div>
            <button type="button" onClick={downloadIcs}>
              <Icon svg={calendarIcon} />
              Añadir a mi calendario (.ics)
            </button>
            <p class="hint">El aviso te llega un día antes de esa fecha.</p>
          </div>
        )}
      </div>
    </form>
  );
}
