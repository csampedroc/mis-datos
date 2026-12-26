import { formatMonth, monthThroughNextWeek, parseIsoDate } from '../lib/dates';

const WEEKDAYS = [...'LMXJVSD'];
const CIRCLE = 'M33 6C20 1 5 8 4 20c-1 11 12 16 23 15 12-1 19-9 17-18C42 8 31 4 20 6';

/** A wall calendar with the date circled by hand; the date is always written beside it too. */
export default function Month({ iso }: { iso: string }) {
  const due = parseIsoDate(iso).getUTCDate();
  return (
    <div class="month" aria-hidden="true">
      <p class="month-name">{formatMonth(iso)}</p>
      <div class="month-days">
        {WEEKDAYS.map((name) => (
          <b key={name}>{name}</b>
        ))}
        {monthThroughNextWeek(iso).map((day, index) =>
          day === due ? (
            <span key={index} class="month-due">
              {day}
              <svg width="48" height="40" viewBox="0 0 48 40">
                <path d={CIRCLE} />
              </svg>
            </span>
          ) : (
            <span key={index}>{day}</span>
          ),
        )}
      </div>
    </div>
  );
}
