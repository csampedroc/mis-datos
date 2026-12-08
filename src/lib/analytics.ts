import { RIGHT_IDS } from './rights';

const LETTER_OUTPUTS = ['pdf', 'text', 'share', 'mailto'] as const;

/** Closed list: each event names its allowed properties and the only values they may take. */
const EVENTS = {
  assistant_result: { right: RIGHT_IDS },
  letter_generated: { right: [...RIGHT_IDS, 'spdp'], output: LETTER_OUTPUTS },
  deadline_calculated: {},
  ics_downloaded: {},
  watermark_applied: {},
  escalation_viewed: {},
} as const satisfies Record<string, Record<string, readonly string[]>>;

type Events = typeof EVENTS;
export type AnalyticsEvent = keyof Events;
type Props<E extends AnalyticsEvent> = {
  [K in keyof Events[E]]: Events[E][K] extends readonly (infer V)[] ? V : never;
};

declare global {
  interface Window {
    umami?: { track: (event: string, data?: Record<string, string>) => void };
  }
}

export function sanitizeEvent(event: string, props: Record<string, string>) {
  if (!Object.hasOwn(EVENTS, event)) return null;
  const allowed: Record<string, readonly string[]> = EVENTS[event as AnalyticsEvent];
  const keys = Object.keys(props);
  if (keys.length !== Object.keys(allowed).length) return null;
  for (const key of keys) {
    if (!allowed[key]?.includes(props[key]!)) return null;
  }
  return { event, props };
}

export function track<E extends AnalyticsEvent>(
  event: E,
  ...[props]: keyof Events[E] extends never ? [] : [Props<E>]
): void {
  const clean = sanitizeEvent(event, (props ?? {}) as Record<string, string>);
  if (clean && typeof window !== 'undefined') window.umami?.track(clean.event, clean.props);
}
