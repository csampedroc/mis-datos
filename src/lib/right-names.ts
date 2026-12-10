import type { RightId } from './rights';

/** "Derecho de acceso" -> "de acceso", to write "ejercer mi derecho de acceso". */
export function rightNames(guides: { id: RightId; title: string }[]): Record<RightId, string> {
  return Object.fromEntries(guides.map((g) => [g.id, g.title.replace(/^Derecho /, '')])) as Record<
    RightId,
    string
  >;
}
