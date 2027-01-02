import type { ComponentChildren } from 'preact';
import sparklesIcon from '../assets/icons/sparkles.svg?raw';
import { AI_MARKS, LATEST_MESSAGE } from '../lib/chat';
import type { Origin } from '../lib/triage';
import Icon from './Icon';

interface Props {
  /** Who explains the right when the AI took part, so the turn carries the AI mark. */
  ai?: Origin;
  /** The newest turn, which takes the focus. */
  latest?: boolean;
  children: ComponentChildren;
}

/** One assistant turn: its bubble, marked when the AI took part. */
export default function AssistantTurn({ ai, latest = false, children }: Props) {
  const focus = latest ? { id: LATEST_MESSAGE, tabIndex: -1 } : {};
  return (
    <li class="turn" {...focus}>
      <div class="msg">
        {ai && (
          <p class="ai-line">
            <span class="ai-mark" role="img" aria-label={AI_MARKS[ai].icon}>
              <Icon svg={sparklesIcon} />
            </span>
            {AI_MARKS[ai].line}
          </p>
        )}
        {children}
      </div>
    </li>
  );
}
