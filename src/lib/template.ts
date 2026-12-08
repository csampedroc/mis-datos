export type TemplateValues = Record<string, string | undefined>;

const SECTION = /\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g;
const PLACEHOLDER = /\{\{(\w+)\}\}/g;

/** Fills {{key}} placeholders; {{#key}}…{{/key}} sections are kept only when key has a value. */
export function fillTemplate(template: string, values: TemplateValues): string {
  const value = (key: string) => values[key]?.trim() ?? '';
  return template
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(SECTION, (_match, key: string, inner: string) => (value(key) ? inner : ''))
    .replace(PLACEHOLDER, (_match, key: string) => value(key))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
