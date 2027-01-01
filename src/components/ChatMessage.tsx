import retryIcon from '../assets/icons/rotate-ccw.svg?raw';
import noIcon from '../assets/icons/thumbs-down.svg?raw';
import yesIcon from '../assets/icons/thumbs-up.svg?raw';
import { track } from '../lib/analytics';
import {
  FALLBACK_TEXTS,
  FEEDBACK,
  GROUNDS_TITLE,
  OUT_OF_SCOPE_TEXT,
  RELATED_SUMMARY,
  rightOptions,
  SEARCHING,
  TRY_AGAIN,
  WRITE_LETTER,
  type ChatMessage as Message,
  type Vote,
} from '../lib/chat';
import { START_NODE, type TreeNode, type TreeOption } from '../lib/decision-tree';
import { EXTERNAL_LINK } from '../lib/external-link';
import { companyStepPath, type RightId, type RightInfo } from '../lib/rights';
import type { Citation } from '../lib/triage';
import AssistantTurn from './AssistantTurn';
import CaseList from './CaseList';
import CommonCases from './CommonCases';
import FeedbackReason from './FeedbackReason';
import Icon from './Icon';
import RedactedText from './RedactedText';

interface Props {
  message: Message;
  /** Only the newest message offers options, feedback and focus. */
  latest: boolean;
  nodes: TreeNode[];
  rights: Record<RightId, RightInfo>;
  vote: Vote | null;
  onPick: (option: TreeOption) => void;
  onToGenerator: (right: RightId, suggested: string | null) => void;
  onFeedback: (answer: Vote) => void;
  onRetry: () => void;
}

const TEXT = {
  yourRight: 'Te corresponde:',
  outOfScope: 'Esto no parece un caso de protección de datos',
  answerBelow: 'Respóndele abajo, con tus palabras.',
  pickOrTell: 'Elige una opción o cuéntamelo abajo con tus palabras.',
  tellOrPick: 'Cuéntamelo abajo con tus palabras, o mira los casos más comunes.',
  deadline: 'Plazo de respuesta de la empresa:',
  official: 'Leer el texto oficial',
  helped: '¿Te sirvió?',
  thanks: 'Gracias por contarnos.',
};

function cite(citation: Citation) {
  return (
    <details key={citation.chunk_id}>
      <summary>{citation.article ?? citation.title}</summary>
      <p>{citation.excerpt}</p>
      <a href={citation.url} {...EXTERNAL_LINK}>
        {TEXT.official}
      </a>
    </details>
  );
}

/** One message of the assistant chat: what the person said, a tree step or an AI reply. */
export default function ChatMessage({
  message,
  latest,
  nodes,
  rights,
  vote,
  onPick,
  onToGenerator,
  onFeedback,
  onRetry,
}: Props) {
  const nodeOf = (id: string) => nodes.find((node) => node.id === id)!;
  const casesOf = (id: string) =>
    latest && <CommonCases options={nodeOf(id).options} onPick={onPick} />;

  const writeLetter = (right: RightId, onClick: () => void) => (
    <a class="button" href={companyStepPath(right)} onClick={onClick}>
      {WRITE_LETTER}
    </a>
  );

  const heading = (right: RightId) => (
    <h2>
      {TEXT.yourRight} {rights[right].title}
    </h2>
  );

  const deadline = (right: RightId) =>
    rights[right].deadline && (
      <p>
        {TEXT.deadline} {rights[right].deadline}.
      </p>
    );

  if (message.kind === 'said') {
    return (
      <li class="turn turn-person">
        <p class="msg msg-person">
          <RedactedText text={message.text} />
        </p>
      </li>
    );
  }
  if (message.kind === 'searching') {
    return (
      <AssistantTurn ai="model" latest={latest}>
        <p role="status" class="typing">
          <span class="visually-hidden">{SEARCHING}</span>
          <span class="typing-dot" aria-hidden="true" />
          <span class="typing-dot" aria-hidden="true" />
          <span class="typing-dot" aria-hidden="true" />
        </p>
      </AssistantTurn>
    );
  }
  if (message.kind === 'question') {
    const node = nodeOf(message.node);
    return (
      <AssistantTurn latest={latest}>
        <p class="msg-title">{node.text}</p>
        <p>{TEXT.tellOrPick}</p>
        {casesOf(node.id)}
      </AssistantTurn>
    );
  }
  if (message.kind === 'right') {
    const { summary, article, articleUrl } = rights[message.right];
    return (
      <AssistantTurn latest={latest}>
        {heading(message.right)}
        <p>{summary}</p>
        <section aria-label={GROUNDS_TITLE}>
          <h3>{GROUNDS_TITLE}</h3>
          <p>
            {article}.{' '}
            <a href={articleUrl} {...EXTERNAL_LINK}>
              {TEXT.official}
            </a>
          </p>
        </section>
        {deadline(message.right)}
        {writeLetter(message.right, () => track('assistant_result', { right: message.right }))}
      </AssistantTurn>
    );
  }
  if (message.kind === 'ask') {
    return (
      <AssistantTurn ai="model" latest={latest}>
        <p class="msg-title">{message.question}</p>
        <p class="hint">{message.rights.length ? TEXT.pickOrTell : TEXT.answerBelow}</p>
        {latest && (
          <CaseList
            options={rightOptions(nodeOf(START_NODE).options, message.rights)}
            onPick={onPick}
          />
        )}
      </AssistantTurn>
    );
  }
  if (message.kind === 'fallback') {
    return (
      <AssistantTurn latest={latest}>
        <h2>{message.title}</h2>
        <p>{FALLBACK_TEXTS[message.next]}</p>
        <div class="fallback-actions">
          {message.next === 'retry' && latest && (
            <button type="button" onClick={onRetry}>
              <Icon svg={retryIcon} />
              {TRY_AGAIN}
            </button>
          )}
          {casesOf(START_NODE)}
        </div>
      </AssistantTurn>
    );
  }

  const { answer } = message;
  const right = answer.kind === 'right' ? answer.right_id : null;
  return (
    <AssistantTurn ai={right ? answer.explanation_source : 'model'} latest={latest}>
      {right ? (
        <>
          {heading(right)}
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
          {deadline(right)}
          <div class="actions">
            {writeLetter(right, () => onToGenerator(right, answer.suggested_request))}
          </div>
        </>
      ) : (
        <>
          <h2>{TEXT.outOfScope}</h2>
          <p>{OUT_OF_SCOPE_TEXT}</p>
          {casesOf(START_NODE)}
        </>
      )}
      {latest &&
        right &&
        (vote ? (
          <>
            <p role="status">{TEXT.thanks}</p>
            {vote === 'no' && <FeedbackReason />}
          </>
        ) : (
          <div class="actions feedback">
            <span>{TEXT.helped}</span>
            <button
              type="button"
              class="secondary feedback-button"
              aria-label={FEEDBACK.yes}
              onClick={() => onFeedback('yes')}
            >
              <Icon svg={yesIcon} />
            </button>
            <button
              type="button"
              class="secondary feedback-button"
              aria-label={FEEDBACK.no}
              onClick={() => onFeedback('no')}
            >
              <Icon svg={noIcon} />
            </button>
          </div>
        ))}
    </AssistantTurn>
  );
}
