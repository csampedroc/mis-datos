import { useEffect, useRef, useState } from 'preact/hooks';
import restartIcon from '../assets/icons/rotate-ccw.svg?raw';
import sendIcon from '../assets/icons/send.svg?raw';
import exampleIcon from '../assets/icons/shuffle.svg?raw';
import sparklesIcon from '../assets/icons/sparkles.svg?raw';
import { NO_RIGHT, track } from '../lib/analytics';
import {
  CHAT_START,
  HOW_IT_WORKS_HREF,
  answerTo,
  joinCase,
  LATEST_MESSAGE,
  NEXT_EXAMPLE,
  pickOption,
  reachedRight,
  replies,
  RESTART,
  roomLeft,
  type ChatMessage as Message,
} from '../lib/chat';
import type { TreeNode, TreeOption } from '../lib/decision-tree';
import { savePrefill } from '../lib/prefill';
import { redact } from '../lib/redact';
import type { RightId } from '../lib/rights';
import { requestTriage, type TriageResult } from '../lib/triage';
import ChatMessage from './ChatMessage';
import Icon from './Icon';
import RedactedText from './RedactedText';

interface Props {
  apiUrl: string;
  nodes: TreeNode[];
  rightTitles: Record<RightId, string>;
  deadlineLabels: Partial<Record<RightId, string>>;
}

const EXAMPLES = [
  'Un banco me llama todos los días para ofrecerme una tarjeta que nunca pedí.',
  'Quiero saber qué datos míos tiene una aseguradora y de dónde los sacó.',
  'Cerré mi cuenta en una tienda en línea y quiero que borren mis datos.',
];
const CASE_TEXT = 'case-text';
const CASE_HINT = 'case-hint';
const CASE_COUNT = 'case-count';
const LOG_LABEL = 'Conversación con el asistente';
const SHOW_WINDOW: ScrollIntoViewOptions = { block: 'start' };
const SHOW_LATEST: ScrollIntoViewOptions = { block: 'nearest' };
const COMPOSER_HEIGHT = '--composer-height';
const TEXT = {
  who: 'Asistente de ¿Y mis datos?',
  whoHint: 'Orientación, no asesoría legal',
  caseLabel: 'Tu caso, con tus palabras',
  caseHint: 'No hace falta tu nombre ni el de otras personas.',
  characters: 'caracteres',
  preview: 'Esto es lo que se enviará. Lo resaltado se reemplazó para proteger tus datos.',
  send: 'Consultar',
  example: 'Por ejemplo:',
  legend:
    'Lo marcado con este ícono lo escribe una IA a partir de la ley (LOPDP). Es orientación, no asesoría legal.',
  howItWorks: 'Cómo funciona',
  full: 'Ya no caben más detalles. Empieza de nuevo para contar tu caso de otra forma.',
};

/** One chat for the guided questions and the AI triage: options never need AI, free text does. */
export default function AssistantChat({ apiUrl, nodes, rightTitles, deadlineLabels }: Props) {
  const [messages, setMessages] = useState<Message[]>(CHAT_START);
  const [texts, setTexts] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [example, setExample] = useState(0);
  const [thanked, setThanked] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const chat = useRef(0);
  const windowRef = useRef<HTMLElement>(null);
  const composerRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const composer = composerRef.current;
    if (!composer) return;
    const root = document.documentElement.style;
    const observer = new ResizeObserver(() =>
      root.setProperty(COMPOSER_HEIGHT, `${composer.offsetHeight}px`),
    );
    observer.observe(composer);
    return () => {
      observer.disconnect();
      root.removeProperty(COMPOSER_HEIGHT);
    };
  }, []);

  useEffect(() => {
    if (!focusId) return;
    const target = document.getElementById(focusId);
    target?.focus({ preventScroll: true });
    windowRef.current?.scrollIntoView(SHOW_WINDOW);
    target?.scrollIntoView(SHOW_LATEST);
  }, [messages]);

  const add = (next: Message[]) => {
    setFocusId(LATEST_MESSAGE);
    setMessages((current) => [...current, ...next]);
  };

  const record = (result: TriageResult) => {
    if (result.kind === 'fallback') return track('ai_fallback', { reason: result.reason });
    track('ai_result', { kind: result.kind, right_id: result.right_id ?? NO_RIGHT });
  };

  const send = async () => {
    const said = text.trim();
    const sent = [...texts, asking === null ? said : answerTo(asking, said)];
    setTexts(sent);
    setText('');
    setThanked(false);
    track('ai_submitted');
    add([{ kind: 'said', text: redact(said) }, { kind: 'searching' }]);
    await consult(sent);
  };

  const consult = async (sent: string[]) => {
    const asked = chat.current;
    const result = await requestTriage(joinCase(sent), { apiUrl });
    if (asked !== chat.current) return;
    record(result);
    setMessages((current) => {
      const settled = current.filter((message) => message.kind !== 'searching');
      return [...settled, ...replies(result, settled)];
    });
  };

  const retry = async () => {
    track('ai_retry');
    setFocusId(LATEST_MESSAGE);
    setMessages((current) => [...current.slice(0, -1), { kind: 'searching' }]);
    await consult(texts);
  };

  const pick = (option: TreeOption) => add(pickOption(option));

  const toGenerator = (right: RightId, suggested: string | null) => {
    if (suggested) savePrefill(right, suggested);
    track('ai_to_generator', { right_id: right });
  };

  const feedback = (answer: 'yes' | 'no') => {
    track('ai_feedback', { answer });
    setThanked(true);
  };

  const restart = () => {
    chat.current += 1;
    setFocusId(CASE_TEXT);
    setMessages(CHAT_START);
    setTexts([]);
    setText('');
  };

  const last = messages.at(-1);
  const asking = last?.kind === 'ask' ? last.question : null;
  const room = roomLeft(asking === null ? texts : [...texts, answerTo(asking, '')]);
  const busy = last?.kind === 'searching';

  const sendOnEnter = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    if (text.trim() && !busy) void send();
  };

  const done = reachedRight(messages);
  const started = messages.length > CHAT_START.length;
  const redacted = redact(text);

  return (
    <>
      <section class={started ? 'chat chat-started' : 'chat'} ref={windowRef}>
        <header class="chat-head">
          <p class="chat-who">
            <strong>{TEXT.who}</strong>
            <span>{TEXT.whoHint}</span>
          </p>
          {started && (
            <button type="button" class="inline-link" onClick={restart}>
              <Icon svg={restartIcon} />
              {RESTART}
            </button>
          )}
        </header>
        <div class="chat-log" role="log" aria-label={LOG_LABEL}>
          <ol>
            {messages.map((message, index) => (
              <ChatMessage
                key={index}
                message={message}
                latest={index === messages.length - 1}
                nodes={nodes}
                rightTitles={rightTitles}
                deadlineLabels={deadlineLabels}
                thanked={thanked}
                onPick={pick}
                onToGenerator={toGenerator}
                onFeedback={feedback}
                onRetry={retry}
              />
            ))}
          </ol>
        </div>
        {!done && (
          <form
            ref={composerRef}
            class="chat-composer"
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
          >
            <label for={CASE_TEXT}>{TEXT.caseLabel}</label>
            <p class="hint" id={CASE_HINT}>
              {TEXT.caseHint}
            </p>
            {redacted !== text && (
              <>
                <p class="hint">{TEXT.preview}</p>
                <p class="card review">
                  <RedactedText text={redacted} />
                </p>
              </>
            )}
            <div class="composer">
              <textarea
                id={CASE_TEXT}
                aria-describedby={`${CASE_HINT} ${CASE_COUNT}`}
                maxLength={room}
                disabled={!room}
                placeholder={asking === null ? `${TEXT.example} ${EXAMPLES[example]}` : undefined}
                value={text}
                onInput={(event) => setText(event.currentTarget.value)}
                onKeyDown={sendOnEnter}
              />
              <button type="submit" disabled={!text.trim() || busy}>
                <Icon svg={sendIcon} />
                <span class="send-label">{TEXT.send}</span>
              </button>
            </div>
            <div class="chat-tools">
              <p class="hint" id={CASE_COUNT}>
                {room ? `${text.length} / ${room} ${TEXT.characters}` : TEXT.full}
              </p>
              {asking === null && !text && (
                <button
                  type="button"
                  class="inline-link"
                  onClick={() => setExample((example + 1) % EXAMPLES.length)}
                >
                  <Icon svg={exampleIcon} />
                  {NEXT_EXAMPLE}
                </button>
              )}
            </div>
          </form>
        )}
      </section>
      <p class="hint chat-legend">
        <Icon svg={sparklesIcon} /> {TEXT.legend} <a href={HOW_IT_WORKS_HREF}>{TEXT.howItWorks}</a>
      </p>
    </>
  );
}
