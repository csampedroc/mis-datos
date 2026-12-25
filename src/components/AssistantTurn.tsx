import type { ComponentChildren } from 'preact';
import sparklesIcon from '../assets/icons/sparkles.svg?raw';
import { AI_MARK, LATEST_MESSAGE } from '../lib/chat';
import Icon from './Icon';

interface Props {
  /** Written by the AI, so it carries the AI mark. */
  ai?: boolean;
  /** The newest turn, which takes the focus. */
  latest?: boolean;
  /** Quick replies shown under the bubble, on the person's side. */
  replies?: ComponentChildren;
  children: ComponentChildren;
}

const AI_LINE = 'Respuesta con IA';

/** One assistant turn: its bubble, marked when the AI wrote it, and its quick replies. */
export default function AssistantTurn({ ai = false, latest = false, replies, children }: Props) {
  const focus = latest ? { id: LATEST_MESSAGE, tabIndex: -1 } : {};
  return (
    <li class="turn" {...focus}>
      <div class="msg">
        {ai && (
          <p class="ai-line">
            <span class="ai-mark" role="img" aria-label={AI_MARK}>
              <Icon svg={sparklesIcon} />
            </span>
            {AI_LINE}
          </p>
        )}
        {children}
      </div>
      {replies}
    </li>
  );
}
