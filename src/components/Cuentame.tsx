import { useState } from 'preact/hooks';
import { NO_RIGHT, track } from '../lib/analytics';
import type { TreeNode } from '../lib/decision-tree';
import { savePrefill } from '../lib/prefill';
import { LABELS, redact } from '../lib/redact';
import type { RightId } from '../lib/rights';
import {
  MAX_DESCRIPTION,
  requestTriage,
  type Answer,
  type Citation,
  type FallbackReason,
  type TriageResult,
} from '../lib/triage';
import DecisionTree from './DecisionTree';

interface Props {
  apiUrl: string;
  nodes: TreeNode[];
  rightTitles: Record<RightId, string>;
  deadlineLabels: Partial<Record<RightId, string>>;
}

type Step = 'write' | 'loading' | 'answer' | 'tree';

const EXAMPLES = [
  'Un banco me llama todos los días para ofrecerme una tarjeta que nunca pedí.',
  'Quiero saber qué datos míos tiene una aseguradora y de dónde los sacó.',
  'Pagué una deuda hace un año y sigo apareciendo como moroso.',
  'Cerré mi cuenta en una tienda en línea y quiero que borren mis datos.',
];
const UNCLEAR_ROUNDS = 1;
export const GROUNDS_TITLE = 'Fundamento legal';
export const RELATED_SUMMARY = 'Relacionado';
const AI_LABEL = 'Orientación generada con IA a partir de la ley. No es asesoría legal.';
export const TREE_TITLES = {
  unclear: 'No pude entender bien tu caso',
  unavailable: 'El asistente no está disponible ahora',
  limit: 'Llegaste al límite de consultas por ahora',
};
const TREE_TITLE_BY_REASON: Partial<Record<FallbackReason, string>> = {
  validation: TREE_TITLES.unclear,
  limit: TREE_TITLES.limit,
};
export const GUIDED_QUESTIONS = 'responde unas preguntas y te guiamos';
export const NEXT_EXAMPLE = 'Ver otro ejemplo';
export const ADD_DETAIL = 'Agrégalo a tu texto y vuelve a consultar.';
const STEP_HEADING = 'cuentame-step';
const CASE_TEXT = 'case-text';
const GENERIC_QUESTION =
  'Cuéntanos un poco más: ¿qué hizo la empresa con tus datos y qué quieres que pase?';
const REDACTION_LABELS: string[] = Object.values(LABELS);
const LABEL_SPLIT = new RegExp(
  `(${REDACTION_LABELS.map((label) => label.replace(/[[\]]/g, '\\$&')).join('|')})`,
);

function Redacted({ text }: { text: string }) {
  return (
    <p class="card review">
      {text
        .split(LABEL_SPLIT)
        .map((part, index) =>
          REDACTION_LABELS.includes(part) ? <mark key={index}>{part}</mark> : part,
        )}
    </p>
  );
}

function cite(citation: Citation) {
  return (
    <details key={citation.chunk_id}>
      <summary>{citation.article ?? citation.title}</summary>
      <p>{citation.excerpt}</p>
      <a href={citation.url}>Leer el texto oficial</a>
    </details>
  );
}

export default function Cuentame({ apiUrl, nodes, rightTitles, deadlineLabels }: Props) {
  const [text, setText] = useState('');
  const [step, setStep] = useState<Step>('write');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [question, setQuestion] = useState<string | null>(null);
  const [unclearRounds, setUnclearRounds] = useState(0);
  const [example, setExample] = useState(0);
  const [thanked, setThanked] = useState(false);
  const [treeTitle, setTreeTitle] = useState(TREE_TITLES.unclear);

  const show = (next: Step) => {
    setStep(next);
    requestAnimationFrame(() =>
      (document.getElementById(STEP_HEADING) ?? document.getElementById(CASE_TEXT))?.focus(),
    );
  };

  const settle = (result: TriageResult) => {
    if (result.kind === 'fallback') {
      track('ai_fallback', { reason: result.reason });
      setTreeTitle(TREE_TITLE_BY_REASON[result.reason] ?? TREE_TITLES.unavailable);
      return show('tree');
    }
    track('ai_result', { kind: result.kind, right_id: result.right_id ?? NO_RIGHT });
    if (result.kind === 'unclear') {
      if (unclearRounds >= UNCLEAR_ROUNDS) {
        setTreeTitle(TREE_TITLES.unclear);
        return show('tree');
      }
      setUnclearRounds(unclearRounds + 1);
      setQuestion(result.clarifying_question ?? GENERIC_QUESTION);
      return show('write');
    }
    setAnswer(result);
    setThanked(false);
    show('answer');
  };

  const send = async () => {
    track('ai_submitted');
    show('loading');
    settle(await requestTriage(text, { apiUrl }));
  };

  const feedback = (answerValue: 'yes' | 'no') => {
    track('ai_feedback', { answer: answerValue });
    setThanked(true);
  };

  const restart = () => {
    setText('');
    setAnswer(null);
    setQuestion(null);
    setUnclearRounds(0);
    show('write');
  };

  const toGenerator = (right: RightId, suggested: string | null) => {
    if (suggested) savePrefill(right, suggested);
    track('ai_to_generator', { right_id: right });
  };

  return (
    <section>
      {(step === 'write' || step === 'tree') && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          {question && step === 'write' && (
            <div class="card">
              <h2 id={STEP_HEADING} tabIndex={-1}>
                Necesitamos un detalle más
              </h2>
              <p>{question}</p>
              <p>{ADD_DETAIL}</p>
            </div>
          )}
          <div class="field">
            <label for={CASE_TEXT}>Tu caso, con tus palabras</label>
            <p class="hint" id="case-hint">
              No hace falta tu nombre ni el de otras personas.
            </p>
            <textarea
              id={CASE_TEXT}
              aria-describedby="case-hint case-count"
              maxLength={MAX_DESCRIPTION}
              placeholder={`Por ejemplo: ${EXAMPLES[example]}`}
              value={text}
              onInput={(event) => setText(event.currentTarget.value)}
            />
            <p class="hint" id="case-count">
              {text.length} / {MAX_DESCRIPTION} caracteres
            </p>
          </div>
          {text.trim() && (
            <>
              <p class="hint">
                Esto es lo que se enviará. Lo resaltado se reemplazó para proteger tus datos.
              </p>
              <Redacted text={redact(text)} />
            </>
          )}
          <div class="actions">
            <button type="submit" disabled={!text.trim()}>
              Consultar
            </button>
            {!text && (
              <button
                type="button"
                class="secondary"
                onClick={() => setExample((example + 1) % EXAMPLES.length)}
              >
                {NEXT_EXAMPLE}
              </button>
            )}
          </div>
        </form>
      )}

      {step === 'loading' && (
        <p id={STEP_HEADING} tabIndex={-1} role="status" class="searching">
          Buscando en la ley…
        </p>
      )}

      {step === 'tree' && (
        <div>
          <h2 id={STEP_HEADING} tabIndex={-1}>
            {treeTitle}
          </h2>
          <p>
            Responde unas preguntas y te llevamos a tu solicitud. Lo que escribiste sigue arriba.
          </p>
          <DecisionTree nodes={nodes} />
        </div>
      )}

      {step === 'answer' && answer && (
        <div class="card arrives">
          <p class="hint">{AI_LABEL}</p>
          {answer.kind === 'right' && answer.right_id ? (
            <>
              <h2 id={STEP_HEADING} tabIndex={-1}>
                Te corresponde: {rightTitles[answer.right_id]}
              </h2>
              <p>{answer.explanation}</p>
              <section aria-labelledby="grounds-title">
                <h3 id="grounds-title">{GROUNDS_TITLE}</h3>
                {answer.grounds.map(cite)}
              </section>
              {answer.related.length > 0 && (
                <details class="fold">
                  <summary>{`${RELATED_SUMMARY} (${answer.related.length})`}</summary>
                  {answer.related.map(cite)}
                </details>
              )}
              {deadlineLabels[answer.right_id] && (
                <p>
                  Plazo de respuesta de la empresa: {deadlineLabels[answer.right_id]}.{' '}
                  <a href={`/plazos?derecho=${answer.right_id}`}>Calcula la fecha</a>.
                </p>
              )}
              <div class="actions">
                <a
                  class="button"
                  href={`/solicitud/${answer.right_id}`}
                  onClick={() => toGenerator(answer.right_id!, answer.suggested_request)}
                >
                  Generar mi solicitud
                </a>
              </div>
            </>
          ) : (
            <>
              <h2 id={STEP_HEADING} tabIndex={-1}>
                Esto no parece un caso de protección de datos
              </h2>
              <p>{answer.out_of_scope_hint ?? answer.explanation}</p>
              <div class="actions">
                <a class="button button-secondary" href="/asistente">
                  Responder unas preguntas
                </a>
              </div>
            </>
          )}
          {thanked ? (
            <p role="status">Gracias por contarnos.</p>
          ) : (
            <div class="actions">
              <span>¿Te sirvió?</span>
              <button type="button" class="secondary" onClick={() => feedback('yes')}>
                Sí
              </button>
              <button type="button" class="secondary" onClick={() => feedback('no')}>
                No
              </button>
            </div>
          )}
          <div class="actions">
            <button type="button" class="secondary" onClick={restart}>
              Contar otro caso
            </button>
          </div>
        </div>
      )}
      {step !== 'tree' && (
        <p>
          Si prefieres no escribir, <a href="/asistente">{GUIDED_QUESTIONS}</a>.
        </p>
      )}
    </section>
  );
}
