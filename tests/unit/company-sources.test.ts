import { describe, expect, it } from 'vitest';
import { QUOTE_MAX, findEmails, htmlToText, robotsAllows } from '../../src/lib/company-sources';

describe('htmlToText', () => {
  it('keeps visible text, one block per line, without scripts or styles', () => {
    const html =
      '<style>p{}</style><p>Escr&iacute;benos a <b>datos@ejemplo.com</b>.</p><script>x()</script><div>Fin&nbsp;&#8211; ok</div>';
    expect(htmlToText(html)).toBe('Escríbenos a datos@ejemplo.com.\nFin – ok');
  });

  it.each(['&lt;script&gt;x()&lt;/script&gt;', '<scr<script>ipt>x()</script>', '<<b>img src=x>'])(
    'never returns markup, even escaped or nested: %s',
    (html) => {
      expect(htmlToText(html)).not.toMatch(/[<>]/);
    },
  );
});

describe('findEmails', () => {
  it('returns each email once, lowercased, with the line where it appears', () => {
    const text =
      'Inicio\nPara ejercer tus derechos escribe a Datos@Ejemplo.com.\nOtra vez datos@ejemplo.com';
    expect(findEmails(text)).toEqual([
      {
        email: 'datos@ejemplo.com',
        quote: 'Para ejercer tus derechos escribe a Datos@Ejemplo.com.',
      },
    ]);
  });

  it('ignores image file names that look like emails', () => {
    expect(findEmails('logo@2x.png icon@3x.webp')).toEqual([]);
  });

  it('cuts long lines around the email', () => {
    const line = `${'a '.repeat(QUOTE_MAX)}datos@ejemplo.com${' b'.repeat(QUOTE_MAX)}`;
    const [found] = findEmails(line);
    expect(found?.quote).toContain('datos@ejemplo.com');
    expect(found?.quote.length).toBeLessThanOrEqual(QUOTE_MAX);
  });
});

describe('robotsAllows', () => {
  it.each([
    ['no rules', '', '/privacidad', true],
    ['a disallow for everyone', 'User-agent: *\nDisallow: /', '/privacidad', false],
    ['an empty disallow', 'User-agent: *\nDisallow:', '/privacidad', true],
    ['a longer allow', 'User-agent: *\nDisallow: /\nAllow: /privacidad', '/privacidad', true],
    ['a wildcard', 'User-agent: *\nDisallow: /*.pdf$', '/politica.pdf', false],
    ['a rule for another agent', 'User-agent: Googlebot\nDisallow: /', '/privacidad', true],
  ])('with %s', (_, robots, path, expected) => {
    expect(robotsAllows(robots, path)).toBe(expected);
  });
});
