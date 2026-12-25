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

const SPEAKER = { tree: 'Asistente', ai: 'Asistente con IA' };

/** One assistant turn in the chat: who speaks, the bubble and the replies it offers. */
export default function AssistantTurn({ ai = false, latest = false, replies, children }: Props) {
  const focus = latest ? { id: LATEST_MESSAGE, tabIndex: -1 } : {};
  return (
    <li class="turn" {...focus}>
      <p class="speaker">
        {ai && (
          <span class="ai-mark" role="img" aria-label={AI_MARK}>
            <Icon svg={sparklesIcon} />
          </span>
        )}
        {ai ? SPEAKER.ai : SPEAKER.tree}
      </p>
      <div class="msg">{children}</div>
      {replies}
    </li>
  );
}
