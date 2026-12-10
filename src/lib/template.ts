export type TemplateValues = Record<string, string | undefined>;
export type TemplatePart = { text: string } | { key: string };

const SECTION = /\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g;
const PLACEHOLDER = /\{\{(\w+)\}\}/g;
const COMMENT = /<!--[\s\S]*?-->/g;
const EXTRA_BLANK_LINES = /\n{3,}/g;

function keepSections(template: string, keep: (key: string) => boolean): string {
  return template
    .replace(COMMENT, '')
    .replace(SECTION, (_match, key: string, inner: string) => (keep(key) ? inner : ''));
}

/** Fills {{key}} placeholders; {{#key}}…{{/key}} sections are kept only when key has a value. */
export function fillTemplate(template: string, values: TemplateValues): string {
  const value = (key: string) => values[key]?.trim() ?? '';
  return keepSections(template, (key) => Boolean(value(key)))
    .replace(PLACEHOLDER, (_match, key: string) => value(key))
    .replace(EXTRA_BLANK_LINES, '\n\n')
    .trim();
}

/** Splits a template into text and {{key}} parts, keeping the sections `keep` accepts. */
export function templateParts(template: string, keep: (key: string) => boolean): TemplatePart[] {
  return keepSections(template, keep)
    .replace(EXTRA_BLANK_LINES, '\n\n')
    .trim()
    .split(PLACEHOLDER)
    .map((piece, index): TemplatePart => (index % 2 ? { key: piece } : { text: piece }))
    .filter((part) => !('text' in part) || part.text);
}
