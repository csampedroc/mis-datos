import { START_NODE, type TreeOption } from './decision-tree';
import type { RightId } from './rights';
import {
  MAX_DESCRIPTION,
  type Answer,
  type FallbackReason,
  type Origin,
  type TriageResult,
} from './triage';

export type ChatMessage =
  | { kind: 'said'; text: string }
  | { kind: 'question'; node: string }
  | { kind: 'right'; right: RightId }
  | { kind: 'searching' }
  | { kind: 'answer'; answer: Answer }
  | { kind: 'ask'; question: string; rights: RightId[] }
  | { kind: 'fallback'; title: string; next: FallbackNext };

export const FALLBACK_TITLES = {
  unclear: 'No pude entender bien tu caso',
  undecided: 'Todavía no sé qué derecho te sirve',
  unavailable: 'El asistente no está disponible ahora',
  retry: 'No pude responder esta vez',
  limit: 'Llegaste al límite de consultas por ahora',
};
export const FALLBACK_TEXTS = {
  retry: 'Suele ser algo momentáneo. Inténtalo de nuevo o elige el caso que más se parece al tuyo.',
  rephrase: 'Cuéntalo de otra forma o elige el caso que más se parece al tuyo.',
  more: 'Cuéntame qué hace la empresa con tus datos y qué quieres que pase, o elige el caso que más se parece al tuyo.',
  later:
    'Puedes volver a consultar más tarde. Mientras tanto, elige el caso que más se parece al tuyo.',
};
export type FallbackNext = keyof typeof FALLBACK_TEXTS;
const FALLBACK_BY_REASON: Record<FallbackReason, { title: string; next: FallbackNext }> = {
  error: { title: FALLBACK_TITLES.retry, next: 'retry' },
  timeout: { title: FALLBACK_TITLES.retry, next: 'retry' },
  busy: { title: FALLBACK_TITLES.retry, next: 'retry' },
  budget: { title: FALLBACK_TITLES.unavailable, next: 'later' },
  limit: { title: FALLBACK_TITLES.limit, next: 'later' },
  validation: { title: FALLBACK_TITLES.unclear, next: 'rephrase' },
};
export const TRY_AGAIN = 'Intentar de nuevo';
export const FEEDBACK = { yes: 'Sí, me sirvió', no: 'No me sirvió' } as const;
export type Vote = keyof typeof FEEDBACK;
export const FEEDBACK_REASONS = {
  misunderstood: 'No entendió mi problema',
  unclear: 'La explicación fue difícil de entender',
  generic: 'La respuesta fue demasiado general',
  next_step: 'No sé qué hacer después',
  other: 'Otro motivo',
} as const;
export type FeedbackReasonId = keyof typeof FEEDBACK_REASONS;
export const FEEDBACK_REASON_IDS = Object.keys(FEEDBACK_REASONS) as FeedbackReasonId[];
export const GENERIC_QUESTION =
  'Cuéntanos un poco más: ¿qué hizo la empresa con tus datos y qué quieres que pase?';
export const CHOICE_QUESTION = '¿Qué quieres que pase con tus datos?';
const CASE_SEPARATOR = '\n';
export const QUESTION_LABEL = 'Pregunta del asistente:';
export const ANSWER_LABEL = 'Mi respuesta:';
export const GROUNDS_TITLE = 'Fundamento legal';
export const RELATED_SUMMARY = 'Relacionado';
/** What the AI did in a turn, by who explains the right: the model or our guide. */
export const AI_MARKS: Record<Origin, { icon: string; line: string }> = {
  model: { icon: 'Generado por IA', line: 'Respuesta con IA' },
  deterministic: {
    icon: 'Sugerido por IA',
    line: 'Derecho sugerido con IA. La explicación viene de nuestra guía.',
  },
};
export const WRITE_LETTER = 'Escribir mi carta';
export const LATEST_MESSAGE = 'latest-message';
export const OUT_OF_SCOPE_TEXT =
  'Aquí solo te ayudamos con lo que una empresa hace con tus datos personales. Si es eso, cuéntalo de otra forma o mira los casos comunes.';
export const NEXT_EXAMPLE = 'Ver otro ejemplo';
export const COMMON_CASES = 'Ver casos comunes';
export const SEARCHING = 'Revisando tu caso…';
export const RESTART = 'Empezar de nuevo';
export const HOW_IT_WORKS_HREF = '/privacidad#tu-caso';

export const CHAT_START: ChatMessage[] = [{ kind: 'question', node: START_NODE }];

/** The person's choice and what it leads to; a link option leaves the chat and adds nothing. */
export function pickOption(option: TreeOption): ChatMessage[] {
  const said: ChatMessage = { kind: 'said', text: option.label };
  if ('next' in option) return [said, { kind: 'question', node: option.next }];
  if ('right' in option) return [said, { kind: 'right', right: option.right }];
  return [];
}

/** What the chat answers to a triage result: one AI question at most, with rights to pick when
 * the API offers them, then the tree. */
export function replies(result: TriageResult, before: ChatMessage[]): ChatMessage[] {
  if (result.kind === 'fallback')
    return [{ kind: 'fallback', ...FALLBACK_BY_REASON[result.reason] }];
  if (result.kind !== 'unclear') return [{ kind: 'answer', answer: result }];
  return before.some((message) => message.kind === 'ask')
    ? [{ kind: 'fallback', title: FALLBACK_TITLES.undecided, next: 'more' }]
    : [
        {
          kind: 'ask',
          question: result.options.length ? CHOICE_QUESTION : GENERIC_QUESTION,
          rights: result.options,
        },
      ];
}

/** The common case of each given right, once, in the order the rights come. */
export function rightOptions(options: TreeOption[], rights: RightId[]): TreeOption[] {
  return [...new Set(rights)].flatMap((right) =>
    options.filter((option) => 'right' in option && option.right === right),
  );
}

/** Everything the person wrote, sent as one case. */
export function joinCase(texts: string[]): string {
  return texts.join(CASE_SEPARATOR);
}

/** An answer to the AI question, sent with that question so the model keeps the thread. */
export function answerTo(question: string, said: string): string {
  return [`${QUESTION_LABEL} ${question}`, `${ANSWER_LABEL} ${said}`].join(CASE_SEPARATOR);
}

/** Characters the next message may use so the joined case stays within the API limit. */
export function roomLeft(texts: string[]): number {
  if (!texts.length) return MAX_DESCRIPTION;
  return Math.max(0, MAX_DESCRIPTION - joinCase(texts).length - CASE_SEPARATOR.length);
}

/** Whether the chat already led to a right, so nothing else needs asking. */
export function reachedRight(messages: ChatMessage[]): boolean {
  const last = messages.at(-1);
  return last?.kind === 'right' || (last?.kind === 'answer' && last.answer.kind === 'right');
}
