const AGENT_TOKEN = 'misdatos-verifier';
export const USER_AGENT = `${AGENT_TOKEN} (+https://misdatos.ec/acerca)`;
export const QUOTE_MAX = 240;
const PDF = /application\/pdf|\.pdf($|\?)/i;

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const IMAGE_SUFFIX = /\.(png|jpe?g|gif|svg|webp|avif)$/i;
const BLOCK_END = /<\/(p|div|li|h[1-6]|tr|td|section|article|header|footer)>|<br\s*\/?>/gi;
const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  ntilde: 'ñ',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  Ntilde: 'Ñ',
  uuml: 'ü',
};
const TAG = /<[^>]*>?/g;
const ANGLE_BRACKETS = /[<>]/g;
const HEX = 16;
const DECIMAL = 10;

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, code: string) => {
    if (code.startsWith('#x') || code.startsWith('#X'))
      return String.fromCodePoint(parseInt(code.slice(2), HEX));
    if (code.startsWith('#')) return String.fromCodePoint(parseInt(code.slice(1), DECIMAL));
    return NAMED_ENTITIES[code] ?? entity;
  });
}

function stripTags(html: string): string {
  let previous;
  let text = html;
  do {
    previous = text;
    text = text.replace(TAG, '');
  } while (text !== previous);
  return text;
}

/** Visible text of an HTML page, one block element per line. */
export function htmlToText(html: string): string {
  const withoutCode = html.replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  const untagged = stripTags(withoutCode.replace(BLOCK_END, '\n'));
  const text = decodeEntities(untagged).replace(ANGLE_BRACKETS, '');
  return text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function quoteAround(line: string, index: number, length: number): string {
  if (line.length <= QUOTE_MAX) return line;
  const start = Math.max(0, Math.min(index - (QUOTE_MAX - length) / 2, line.length - QUOTE_MAX));
  return line.slice(start, start + QUOTE_MAX).trim();
}

/** Each distinct email in the text with the line it first appears in. */
export function findEmails(text: string): { email: string; quote: string }[] {
  const found = new Map<string, string>();
  for (const line of text.split('\n')) {
    for (const match of line.matchAll(EMAIL)) {
      const email = match[0].toLowerCase().replace(/\.$/, '');
      if (IMAGE_SUFFIX.test(email) || found.has(email)) continue;
      found.set(email, quoteAround(line, match.index, match[0].length));
    }
  }
  return [...found].map(([email, quote]) => ({ email, quote }));
}

function ruleMatches(rule: string, path: string): boolean {
  const anchored = rule.endsWith('$');
  const pattern = (anchored ? rule.slice(0, -1) : rule)
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${pattern}${anchored ? '$' : ''}`).test(path);
}

/** Whether robots.txt lets our agent fetch the path; the longest matching rule wins. */
export function robotsAllows(robots: string, path: string): boolean {
  const rules: { allow: boolean; path: string }[] = [];
  let agents: string[] = [];
  let inRules = false;
  for (const raw of robots.split('\n')) {
    const [key = '', ...rest] = raw.replace(/#.*/, '').split(':');
    const field = key.trim().toLowerCase();
    const value = rest.join(':').trim();
    if (field === 'user-agent') {
      if (inRules) agents = [];
      inRules = false;
      agents.push(value.toLowerCase());
    } else if (field === 'allow' || field === 'disallow') {
      inRules = true;
      const applies = agents.some((agent) => agent === '*' || AGENT_TOKEN.startsWith(agent));
      if (applies && value) rules.push({ allow: field === 'allow', path: value });
    }
  }
  const matching = rules.filter((rule) => ruleMatches(rule.path, path));
  const longest = Math.max(-1, ...matching.map((rule) => rule.path.length));
  const winners = matching.filter((rule) => rule.path.length === longest);
  return winners.length === 0 || winners.some((rule) => rule.allow);
}

/** Whether a fetched source is a PDF, by its content type or final URL. */
export function isPdfResponse(response: Response): boolean {
  return PDF.test(response.headers.get('content-type') ?? '') || PDF.test(response.url);
}
