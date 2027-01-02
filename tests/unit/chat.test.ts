import { describe, expect, it } from 'vitest';
import {
  CHAT_START,
  ANSWER_LABEL,
  answerTo,
  FALLBACK_TITLES,
  CHOICE_QUESTION,
  GENERIC_QUESTION,
  joinCase,
  pickOption,
  QUESTION_LABEL,
  reachedRight,
  replies,
  rightOptions,
  roomLeft,
  type ChatMessage,
} from '../../src/lib/chat';
import { MAX_DESCRIPTION, type Answer } from '../../src/lib/triage';

const ANSWER: Answer = {
  kind: 'right',
  right_id: 'oposicion',
  explanation: 'Puedes oponerte.',
  explanation_source: 'model',
  grounds: [],
  related: [],
  suggested_request: null,
  options: [],
  out_of_scope_hint: null,
};
const UNCLEAR: Answer = { ...ANSWER, kind: 'unclear', right_id: null };
const CANDIDATES = ['suspension', 'oposicion'] as const;
const ASKED: ChatMessage[] = [{ kind: 'ask', question: '¿Qué pasó?', rights: [] }];

describe('pickOption', () => {
  it.each([
    [
      { label: 'Que dejen de usarlos', icon: 'calls' as const, next: 'stop_using' },
      [
        { kind: 'said', text: 'Que dejen de usarlos' },
        { kind: 'question', node: 'stop_using' },
      ],
    ],
    [
      { label: 'Que borren mis datos', icon: 'delete' as const, right: 'eliminacion' as const },
      [
        { kind: 'said', text: 'Que borren mis datos' },
        { kind: 'right', right: 'eliminacion' },
      ],
    ],
  ])('answers %o', (option, expected) => {
    expect(pickOption(option)).toEqual(expected);
  });
});

describe('replies', () => {
  it.each([
    [
      'a busy API',
      { kind: 'fallback', reason: 'busy' } as const,
      [],
      [{ kind: 'fallback', title: FALLBACK_TITLES.retry, next: 'retry' }],
    ],
    [
      'a request that took too long',
      { kind: 'fallback', reason: 'timeout' } as const,
      [],
      [{ kind: 'fallback', title: FALLBACK_TITLES.retry, next: 'retry' }],
    ],
    [
      'a failed request',
      { kind: 'fallback', reason: 'error' } as const,
      [],
      [{ kind: 'fallback', title: FALLBACK_TITLES.retry, next: 'retry' }],
    ],
    [
      'a spent daily allowance',
      { kind: 'fallback', reason: 'budget' } as const,
      [],
      [{ kind: 'fallback', title: FALLBACK_TITLES.unavailable, next: 'later' }],
    ],
    [
      'the limit',
      { kind: 'fallback', reason: 'limit' } as const,
      [],
      [{ kind: 'fallback', title: FALLBACK_TITLES.limit, next: 'later' }],
    ],
    [
      'a rejected text',
      { kind: 'fallback', reason: 'validation' } as const,
      [],
      [{ kind: 'fallback', title: FALLBACK_TITLES.unclear, next: 'rephrase' }],
    ],
    [
      'a first unclear case with rights to pick',
      { ...UNCLEAR, options: [...CANDIDATES] },
      [],
      [{ kind: 'ask', question: CHOICE_QUESTION, rights: [...CANDIDATES] }],
    ],
    [
      'a first unclear case without rights to pick',
      UNCLEAR,
      [],
      [{ kind: 'ask', question: GENERIC_QUESTION, rights: [] }],
    ],
    [
      'a second unclear case',
      UNCLEAR,
      ASKED,
      [{ kind: 'fallback', title: FALLBACK_TITLES.undecided, next: 'more' }],
    ],
    ['a right', ANSWER, ASKED, [{ kind: 'answer', answer: ANSWER }]],
  ])('after %s', (_, result, before, expected) => {
    expect(replies(result, before)).toEqual(expected);
  });
});

describe('rightOptions', () => {
  it('offers the common case of each right to pick once, in the order given', () => {
    const options = [
      { label: 'Me llaman', icon: 'calls' as const, right: 'oposicion' as const },
      { label: 'Quiero saber', icon: 'look' as const, right: 'acceso' as const },
      { label: 'Que paren por ahora', icon: 'pause' as const, right: 'suspension' as const },
      { label: 'Ya les pedí algo', icon: 'complain' as const, href: '/reclamar' },
    ];

    expect(rightOptions(options, [...CANDIDATES, CANDIDATES[0]])).toEqual([options[2], options[0]]);
  });
});

describe('joinCase', () => {
  it('joins every text the person wrote', () => {
    expect(joinCase(['Me llaman.', 'Es un banco.'])).toBe('Me llaman.\nEs un banco.');
  });
});

describe('answerTo', () => {
  it('keeps the AI question with the answer so the thread survives', () => {
    expect(answerTo(GENERIC_QUESTION, 'Es un banco.')).toBe(
      `${QUESTION_LABEL} ${GENERIC_QUESTION}\n${ANSWER_LABEL} Es un banco.`,
    );
  });
});

describe('roomLeft', () => {
  it.each([
    { texts: [], room: MAX_DESCRIPTION },
    { texts: ['Me llaman.'], room: MAX_DESCRIPTION - 11 },
    { texts: ['x'.repeat(MAX_DESCRIPTION)], room: 0 },
  ])('leaves $room characters after $texts.length texts', ({ texts, room }) => {
    expect(roomLeft(texts)).toBe(room);
  });
});

describe('reachedRight', () => {
  it.each<{ last: ChatMessage; reached: boolean }>([
    { last: { kind: 'right', right: 'acceso' }, reached: true },
    { last: { kind: 'answer', answer: ANSWER }, reached: true },
    { last: { kind: 'answer', answer: { ...ANSWER, kind: 'out_of_scope' } }, reached: false },
    { last: { kind: 'ask', question: GENERIC_QUESTION, rights: [] }, reached: false },
  ])('is $reached when the chat ends in $last.kind', ({ last, reached }) => {
    expect(reachedRight([...CHAT_START, last])).toBe(reached);
  });
});
