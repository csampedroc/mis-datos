import { useState } from 'preact/hooks';
import { track } from '../lib/analytics';
import { FEEDBACK_REASON_IDS, FEEDBACK_REASONS, type FeedbackReasonId } from '../lib/chat';

const TEXT = {
  question: '¿Qué podemos mejorar? (Opcional)',
  thanks: 'Gracias por indicar el motivo.',
};
const QUESTION = 'feedback-reason';

/** An optional second question after a negative vote, answered only from a closed list. */
export default function FeedbackReason() {
  const [sent, setSent] = useState(false);

  const send = (reason: FeedbackReasonId) => {
    track('ai_feedback_reason', { reason });
    setSent(true);
  };

  if (sent) return <p role="status">{TEXT.thanks}</p>;
  return (
    <div role="group" aria-labelledby={QUESTION}>
      <p id={QUESTION}>{TEXT.question}</p>
      <div class="actions">
        {FEEDBACK_REASON_IDS.map((reason) => (
          <button key={reason} type="button" class="secondary" onClick={() => send(reason)}>
            {FEEDBACK_REASONS[reason]}
          </button>
        ))}
      </div>
    </div>
  );
}
