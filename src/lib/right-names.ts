import type { RightId } from './rights';

/** "Derecho de acceso" -> "de acceso", to write "ejercer mi derecho de acceso". */
export function rightNames(guides: { id: RightId; title: string }[]): Record<RightId, string> {
  return Object.fromEntries(guides.map((g) => [g.id, g.title.replace(/^Derecho /, '')])) as Record<
    RightId,
    string
  >;
}

/** "Art. 13 LOPDP" -> "artículo 13", to cite the right's article in a letter. */
export function rightArticles(guides: { id: RightId; article: string }[]): Record<RightId, string> {
  return Object.fromEntries(
    guides.map((g) => [g.id, `artículo ${g.article.match(/\d+/)?.[0]}`]),
  ) as Record<RightId, string>;
}
