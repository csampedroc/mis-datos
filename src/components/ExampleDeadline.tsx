import { useEffect, useState } from 'preact/hooks';
import { formatDayMonth, todayIso } from '../lib/dates';
import { computeDeadline, type DeadlineRule } from '../lib/deadlines';
import Month from './Month';

interface Props {
  rule: DeadlineRule;
  holidays: string[];
  /** The build date: what a visitor reads until the browser knows today's. */
  builtOn: string;
}

/** How long a letter sent today waits for its answer. */
export default function ExampleDeadline({ rule, holidays, builtOn }: Props) {
  const [sentOn, setSentOn] = useState(builtOn);
  useEffect(() => setSentOn(todayIso()), []);
  const { prudent } = computeDeadline(rule, sentOn, holidays);
  return (
    <>
      <div class="calendar">
        <Month iso={prudent} />
      </div>
      <p>
        <strong>La empresa tiene un plazo.</strong> Si la envías el {formatDayMonth(sentOn)}, espera
        hasta el {formatDayMonth(prudent)}. <a href="/plazos">Calcula tu fecha</a>
      </p>
    </>
  );
}
