import sparklesIcon from '../assets/icons/sparkles.svg?raw';
import { track } from '../lib/analytics';
import {
  AI_MARK,
  GROUNDS_TITLE,
  RELATED_SUMMARY,
  WRITE_LETTER,
  type ChatMessage as Message,
} from '../lib/chat';
import { START_NODE, type TreeNode, type TreeOption } from '../lib/decision-tree';
import { companyStepPath, type RightId } from '../lib/rights';
import type { Citation } from '../lib/triage';
import Icon from './Icon';
import OptionList from './OptionList';
import RedactedText from './RedactedText';

interface Props {
  message: Message;
  /** Only the newest message offers options, feedback and focus. */
  latest: boolean;
  nodes: TreeNode[];
  rightTitles: Record<RightId, string>;
  deadlineLabels: Partial<Record<RightId, string>>;
  thanked: boolean;
  onPick: (option: TreeOption) => void;
  onToGenerator: (right: RightId, suggested: string | null) => void;
  onFeedback: (answer: 'yes' | 'no') => void;
}

export const LATEST_MESSAGE = 'latest-message';
const TEXT = {
  yourRight: 'Te corresponde:',
  searching: 'Buscando en la ley…',
  outOfScope: 'Esto no parece un caso de protección de datos',
  answerBelow: 'Respóndele abajo, con tus palabras.',
  pickOne: 'Elige una opción y te llevamos a tu solicitud.',
  deadline: 'Plazo de respuesta de la empresa:',
  calculate: 'Calcula la fecha',
  official: 'Leer el texto oficial',
  helped: '¿Te sirvió?',
  yes: 'Sí',
  no: 'No',
  thanks: 'Gracias por contarnos.',
};

function cite(citation: Citation) {
  return (
    <details key={citation.chunk_id}>
      <summary>{citation.article ?? citation.title}</summary>
      <p>{citation.excerpt}</p>
      <a href={citation.url}>{TEXT.official}</a>
    </details>
  );
}

function AiMark() {
  return (
    <span class="ai-mark" role="img" aria-label={AI_MARK}>
      <Icon svg={sparklesIcon} />
    </span>
  );
}

/** One message of the assistant chat: what the person said, a tree step or an AI reply. */
export default function ChatMessage({
  message,
  latest,
  nodes,
  rightTitles,
  deadlineLabels,
  thanked,
  onPick,
  onToGenerator,
  onFeedback,
}: Props) {
  const nodeOf = (id: string) => nodes.find((node) => node.id === id)!;
  const optionsOf = (id: string) =>
    latest && <OptionList options={nodeOf(id).options} onPick={onPick} />;
  const focus = latest ? { id: LATEST_MESSAGE, tabIndex: -1 } : {};

  const writeLetter = (right: RightId, onClick: () => void) => (
    <a class="button" href={companyStepPath(right)} onClick={onClick}>
      {WRITE_LETTER}
    </a>
  );

  if (message.kind === 'said') {
    return (
      <li class="msg msg-person">
        <p>
          <RedactedText text={message.text} />
        </p>
      </li>
    );
  }
  if (message.kind === 'searching') {
    return (
      <li class="msg">
        <p role="status" class="searching">
          {TEXT.searching}
        </p>
      </li>
    );
  }
  if (message.kind === 'question') {
    const node = nodeOf(message.node);
    return (
      <li class="msg" {...focus}>
        <p class="msg-title">{node.text}</p>
        {optionsOf(node.id)}
      </li>
    );
  }
  if (message.kind === 'right') {
    return (
      <li class="msg" {...focus}>
        <h2>
          {TEXT.yourRight} {rightTitles[message.right]}
        </h2>
        {writeLetter(message.right, () => track('assistant_result', { right: message.right }))}
      </li>
    );
  }
  if (message.kind === 'ask') {
    return (
      <li class="msg msg-ai" {...focus}>
        <AiMark />
        <p class="msg-title">{message.question}</p>
        <p class="hint">{TEXT.answerBelow}</p>
      </li>
    );
  }
  if (message.kind === 'fallback') {
    return (
      <li class="msg" {...focus}>
        <h2>{message.title}</h2>
        <p>{TEXT.pickOne}</p>
        {optionsOf(START_NODE)}
      </li>
    );
  }

  const { answer } = message;
  const right = answer.kind === 'right' ? answer.right_id : null;
  return (
    <li class="msg msg-ai" {...focus}>
      <AiMark />
      {right ? (
        <>
          <h2>
            {TEXT.yourRight} {rightTitles[right]}
          </h2>
          <p>{answer.explanation}</p>
          <section aria-label={GROUNDS_TITLE}>
            <h3>{GROUNDS_TITLE}</h3>
            {answer.grounds.map(cite)}
          </section>
          {answer.related.length > 0 && (
            <details class="fold">
              <summary>{`${RELATED_SUMMARY} (${answer.related.length})`}</summary>
              {answer.related.map(cite)}
            </details>
          )}
          {deadlineLabels[right] && (
            <p>
              {TEXT.deadline} {deadlineLabels[right]}.{' '}
              <a href={`/plazos?derecho=${right}`}>{TEXT.calculate}</a>.
            </p>
          )}
          <div class="actions">
            {writeLetter(right, () => onToGenerator(right, answer.suggested_request))}
          </div>
        </>
      ) : (
        <>
          <h2>{TEXT.outOfScope}</h2>
          <p>{answer.out_of_scope_hint ?? answer.explanation}</p>
          {optionsOf(START_NODE)}
        </>
      )}
      {latest &&
        (thanked ? (
          <p role="status">{TEXT.thanks}</p>
        ) : (
          <div class="actions">
            <span>{TEXT.helped}</span>
            <button type="button" class="secondary" onClick={() => onFeedback('yes')}>
              {TEXT.yes}
            </button>
            <button type="button" class="secondary" onClick={() => onFeedback('no')}>
              {TEXT.no}
            </button>
          </div>
        ))}
    </li>
  );
}
