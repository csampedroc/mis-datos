import { useState } from 'preact/hooks';
import calendarIcon from '../assets/icons/calendar-plus.svg?raw';
import { track } from '../lib/analytics';
import { formatLongDate, parseIsoDate } from '../lib/dates';
import { addBusinessDays, missingHolidayYears } from '../lib/deadlines';
import { buildIcs } from '../lib/ics';
import { downloadBlob, MIME } from './files';
import Icon from './Icon';

interface Props {
  rule: { business_days: number; source: string; note?: string | undefined };
  holidays: string[];
  /** Years whose official holidays are loaded. */
  loadedHolidayYears: string[];
}

export default function ClarificationCalculator({ rule, holidays, loadedHolidayYears }: Props) {
  const [notifiedOn, setNotifiedOn] = useState('');
  const [company, setCompany] = useState('');
  const [deadline, setDeadline] = useState('');
  const [error, setError] = useState('');

  const calculate = (event: Event) => {
    event.preventDefault();
    setDeadline('');
    try {
      parseIsoDate(notifiedOn);
    } catch {
      return setError('Elige una fecha válida.');
    }
    setError('');
    setDeadline(addBusinessDays(notifiedOn, rule.business_days, holidays));
    track('deadline_calculated');
  };

  const downloadIcs = () => {
    const ics = buildIcs({
      date: deadline,
      company,
      kind: 'clarification',
      uid: `${crypto.randomUUID()}@misdatos.ec`,
      now: new Date(),
    });
    downloadBlob(new Blob([ics], { type: MIME.ics }), 'aclaracion.ics');
    track('ics_downloaded');
  };

  const pendingYears = deadline
    ? missingHolidayYears(notifiedOn, deadline, loadedHolidayYears)
    : [];

  return (
    <form onSubmit={calculate} noValidate>
      <div class="field">
        <label for="c-date">Fecha en que la empresa te pidió aclarar</label>
        <input
          id="c-date"
          type="date"
          value={notifiedOn}
          onInput={(e) => setNotifiedOn(e.currentTarget.value)}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? 'c-date-error' : undefined}
        />
        {error && (
          <p class="error" id="c-date-error" role="alert">
            {error}
          </p>
        )}
      </div>
      <button type="submit">Calcular mi plazo</button>

      <div aria-live="polite">
        {deadline && (
          <div class="card">
            <p class="prudent">Tienes hasta el {formatLongDate(deadline)} para responder.</p>
            <p>
              {rule.note} ({rule.source}).
            </p>
            {pendingYears.length > 0 && (
              <p class="notice notice-draft" role="note">
                Aún no están cargados los feriados nacionales de {pendingYears.join(' y ')}: el
                cálculo en días hábiles solo descuenta sábados y domingos. Revisa el calendario
                oficial de feriados.
              </p>
            )}
            <div class="field">
              <label for="c-company">Empresa que te pidió aclarar (opcional)</label>
              <input
                id="c-company"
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
          </div>
        )}
      </div>
    </form>
  );
}
