import { redact } from './redact';
import { RIGHT_IDS, type RightId } from './rights';

export const API_TIMEOUT_MS = 25_000;
export const MAX_DESCRIPTION = 1500;
export const FALLBACK_REASONS = [
  'timeout',
  'budget',
  'limit',
  'busy',
  'validation',
  'error',
] as const;
export const ANSWER_KINDS = ['right', 'unclear', 'out_of_scope'] as const;
export const TRIAGE_PATH = '/v1/triage';
export const ORIGINS = ['deterministic', 'model'] as const;
const SAFE_LINK = /^https:\/\//;

export type Origin = (typeof ORIGINS)[number];
export type FallbackReason = (typeof FALLBACK_REASONS)[number];
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export interface Citation {
  chunk_id: string;
  article: string | null;
  title: string;
  url: string;
  excerpt: string;
}

export interface Ground extends Citation {
  source: Origin;
}

export interface Answer {
  kind: (typeof ANSWER_KINDS)[number];
  right_id: RightId | null;
  explanation: string | null;
  explanation_source: Origin;
  grounds: Ground[];
  related: Citation[];
  suggested_request: string | null;
  options: RightId[];
  out_of_scope_hint: string | null;
}

export type TriageResult = Answer | { kind: 'fallback'; reason: FallbackReason };

interface Options {
  apiUrl: string;
  fetcher?: Fetcher;
  timeoutMs?: number;
}

const fallback = (reason: FallbackReason): TriageResult => ({ kind: 'fallback', reason });

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return values.includes(value as T);
}

function isCitation(value: unknown): value is Citation {
  const citation = value as Partial<Citation> | null;
  return (
    typeof citation?.chunk_id === 'string' &&
    typeof citation.title === 'string' &&
    typeof citation.excerpt === 'string' &&
    (citation.article === null || typeof citation.article === 'string') &&
    typeof citation.url === 'string' &&
    SAFE_LINK.test(citation.url)
  );
}

function isGround(value: unknown): value is Ground {
  return isCitation(value) && isOneOf(ORIGINS, (value as Partial<Ground>).source);
}

function toResult(body: unknown): TriageResult {
  const reply = body as Omit<Partial<Answer>, 'kind' | 'grounds' | 'related' | 'options'> & {
    kind?: unknown;
    reason?: unknown;
    grounds?: unknown;
    related?: unknown;
    options?: unknown;
  };
  if (reply?.kind === 'fallback')
    return fallback(isOneOf(FALLBACK_REASONS, reply.reason) ? reply.reason : 'error');
  if (!isOneOf(ANSWER_KINDS, reply?.kind)) return fallback('error');
  if (!Array.isArray(reply.grounds) || !Array.isArray(reply.related)) return fallback('error');
  if (!reply.grounds.every(isGround) || !reply.related.every(isCitation)) return fallback('error');
  const grounded = isOneOf(RIGHT_IDS, reply.right_id) && reply.grounds.length > 0;
  if (reply.kind === 'right' && !grounded) return fallback('error');
  const options = Array.isArray(reply.options) ? reply.options : [];
  return {
    ...reply,
    explanation_source: isOneOf(ORIGINS, reply.explanation_source)
      ? reply.explanation_source
      : 'model',
    options: options.filter((right) => isOneOf(RIGHT_IDS, right)),
  } as Answer;
}

/** Ask the API about a description, sending only its redacted text; any failure is a fallback. */
export async function requestTriage(
  description: string,
  { apiUrl, fetcher = fetch, timeoutMs = API_TIMEOUT_MS }: Options,
): Promise<TriageResult> {
  try {
    const response = await fetcher(new URL(TRIAGE_PATH, apiUrl).href, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description: redact(description), client_redacted: true }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    return toResult(await response.json());
  } catch (error) {
    return fallback(
      error instanceof DOMException && error.name === 'TimeoutError' ? 'timeout' : 'error',
    );
  }
}
