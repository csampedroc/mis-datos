import { afterEach, describe, expect, it, vi } from 'vitest';
import { NO_RIGHT, sanitizeEvent, track } from '../../src/lib/analytics';

describe('sanitizeEvent', () => {
  it.each([
    ['assistant_result', { right: 'acceso' }, { right: 'acceso' }],
    ['letter_generated', { right: 'acceso', output: 'pdf' }, { right: 'acceso', output: 'pdf' }],
    [
      'letter_generated',
      { right: 'oposicion_acceso', output: 'share' },
      { right: 'oposicion_acceso', output: 'share' },
    ],
    ['letter_sent', {}, {}],
    [
      'ai_result',
      { kind: 'out_of_scope', right_id: NO_RIGHT },
      { kind: 'out_of_scope', right_id: NO_RIGHT },
    ],
  ])('keeps allowed values for %s', (event, props, expected) => {
    expect(sanitizeEvent(event, props)).toEqual({ event, props: expected });
  });

  it.each([
    ['unknown event', 'name_typed', {}],
    ['free text in an allowed key', 'assistant_result', { right: 'ZZTESTNOMBRE' }],
    ['unknown property', 'ics_downloaded', { company: 'Acme' }],
    ['text next to a feedback reason', 'ai_feedback_reason', { reason: 'other', text: 'mi caso' }],
    ['missing required property', 'letter_generated', { right: 'acceso' }],
  ])('drops %s', (_case, event, props) => {
    expect(sanitizeEvent(event, props)).toBeNull();
  });
});

describe('track', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends sanitized events to Umami when it is loaded', () => {
    const umami = { track: vi.fn() };
    vi.stubGlobal('window', { umami });
    track('assistant_result', { right: 'acceso' });
    expect(umami.track).toHaveBeenCalledWith('assistant_result', { right: 'acceso' });
  });

  it('does nothing without Umami', () => {
    vi.stubGlobal('window', {});
    expect(() => track('ics_downloaded')).not.toThrow();
  });
});
