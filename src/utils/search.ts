import type { RedCharacter } from "../types/red";
import { ROLE_INFO } from "./redRules";
import { entry, abilities } from "../data/skills";
const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s·/()：:_-]+/g, "");
export function matches(query: string, ...fields: unknown[]) {
  const text = normalize(fields.join(" "));
  return query
    .trim()
    .split(/\s+/)
    .every((word) => text.includes(normalize(word)));
}
export function matchCard(q: string, c: RedCharacter) {
  return matches(
    q,
    c.handle,
    c.playerName,
    c.role,
    ROLE_INFO[c.role]?.zh,
    abilities[c.role],
    ...c.skills.flatMap((s) => [s.name, entry(s)?.en]),
    ...c.cyberware,
  );
}
