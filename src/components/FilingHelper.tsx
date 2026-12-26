import { useState } from 'preact/hooks';
import { SPDP_FACTS_LIMIT } from '../config/spdp';
import { formatLongDate } from '../lib/dates';
import type { RightId } from '../lib/rights';
import DateInput from './DateInput';

const ISSUES = {
  late: 'La empresa no respondió dentro del plazo.',
  denied: 'La empresa negó mi solicitud.',
  unsatisfactory: 'La respuesta de la empresa no atiende lo que pedí.',
} as const;

const COMPANY_LIST = 'fh-companies';

type Issue = keyof typeof ISSUES;

interface Props {
  rightNames: Record<RightId, string>;
  /** Directory names suggested when the company is typed. */
  companyNames: string[];
}

/** Writes the reasons and the request that the SPDP online form asks for, ready to copy. */
export default function FilingHelper({ rightNames, companyNames }: Props) {
  const [company, setCompany] = useState('');
  const [right, setRight] = useState<RightId | ''>('');
  const [sentOn, setSentOn] = useState('');
  const [issue, setIssue] = useState<Issue | ''>('');
  const [copied, setCopied] = useState('');

  const name = company.trim();
  const texts =
    name && right && sentOn && issue
      ? {
          reasons: `El ${formatLongDate(sentOn)} pedí a ${name} ejercer mi derecho ${rightNames[right]}. ${ISSUES[issue]}`,
          request: `Solicito que la Superintendencia de Protección de Datos Personales disponga que ${name} atienda mi solicitud de ejercicio del derecho ${rightNames[right]}.`,
        }
      : null;

  const copy = (text: string, done: string) => async () => {
    await navigator.clipboard.writeText(text);
    setCopied(done);
  };

  return (
    <form autocomplete="off" onSubmit={(event) => event.preventDefault()} noValidate>
      <div class="field">
        <label for="fh-company">Nombre de la empresa</label>
        <input
          id="fh-company"
          type="text"
          list={COMPANY_LIST}
          value={company}
          onInput={(event) => setCompany(event.currentTarget.value)}
        />
        <datalist id={COMPANY_LIST}>
          {companyNames.map((companyName) => (
            <option key={companyName} value={companyName} />
          ))}
        </datalist>
      </div>
      <div class="field">
        <label for="fh-right">¿Qué derecho pediste?</label>
        <select
          id="fh-right"
          value={right}
          onChange={(event) => setRight(event.currentTarget.value as RightId)}
        >
          <option value="">Elige una opción</option>
          {Object.entries(rightNames).map(([id, rightName]) => (
            <option value={id} key={id}>
              {`Derecho ${rightName}`}
            </option>
          ))}
        </select>
      </div>
      <div class="field">
        <label for="fh-sent">Fecha en que enviaste la solicitud a la empresa</label>
        <DateInput
          id="fh-sent"
          value={sentOn}
          onInput={(event) => setSentOn(event.currentTarget.value)}
        />
      </div>
      <fieldset>
        <legend>¿Qué pasó con tu solicitud?</legend>
        {Object.entries(ISSUES).map(([key, label]) => (
          <label class="choice" key={key}>
            <input
              type="radio"
              name="issue"
              value={key}
              checked={issue === key}
              onChange={() => setIssue(key as Issue)}
            />
            {label}
          </label>
        ))}
      </fieldset>

      {texts ? (
        <>
          <h4>Motivos y circunstancias</h4>
          <p class="text-block" data-testid="filing-reasons">
            {texts.reasons}
          </p>
          <p class="hint">
            {`El formulario acepta hasta ${SPDP_FACTS_LIMIT} caracteres: puedes agregar ahí lo que falte.`}
          </p>
          <button
            type="button"
            class="secondary"
            onClick={copy(texts.reasons, 'Motivos copiados.')}
          >
            Copiar los motivos
          </button>
          <h4>Petición concreta</h4>
          <p class="text-block" data-testid="filing-request">
            {texts.request}
          </p>
          <button
            type="button"
            class="secondary"
            onClick={copy(texts.request, 'Petición copiada.')}
          >
            Copiar la petición
          </button>
        </>
      ) : (
        <p class="hint">Responde las cuatro preguntas y aquí aparecerán los textos.</p>
      )}
      <p role="status" aria-live="polite" class="success">
        {copied}
      </p>
    </form>
  );
}
