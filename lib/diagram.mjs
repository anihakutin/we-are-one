export function layout(people, root, depth) {
  const index = new Map(people.map((p) => [p.id, p]));
  const nodes = [];
  function visit(id, level, slot, kind) {
    const person = index.get(id);
    nodes.push({ person, level, slot, kind });
    if (level + 1 >= depth) return;
    const parents = Array.from(
      new Map(person?.parents.map((p) => [p.id, p]) || []).values(),
    );
    for (let i = 0; i < 2; i++)
      visit(parents[i]?.id, level + 1, slot * 2 + i, parents[i]?.kind);
  }
  visit(root, 0, 0);
  return nodes;
}
export function relatives(people, root) {
  const current = people.find((p) => p.id === root);
  if (!current) return [];
  const parents = new Map(current.parents.map((p) => [p.id, p.kind]));
  const result = [];
  for (const p of people) {
    if (p.id === root) continue;
    const child = p.parents.find((r) => r.id === root);
    const common = p.parents.filter((r) => parents.has(r.id));
    const label =
      parents.get(p.id) ||
      (child
        ? "Child · " + child.kind
        : common.length
          ? "Sibling · " +
            new Set(common.map((r) => r.id)).size +
            (new Set(common.map((r) => r.id)).size === 1
              ? " shared parent"
              : " shared parents")
          : null);
    if (label) result.push({ ...p, label });
  }
  return result;
}
const demoRows = [
  ["Miriam Levin", 1910, "New York", 1, 2],
  ["Samuel Levin", 1881, "Vilna", 3, 4],
  ["Rivka Rosen", 1886, "Kovno", 5, 6],
  ["Isaac Levin", 1852, "Vilna", 7, 8],
  ["Chana Katz", 1857, "Vilna", 9, 10],
  ["Aron Rosen", 1859, "Kovno", 11, 12],
  ["Esther Stein", 1860, "Kovno", 13, 14],
  ["David Levin", 1827, "Vilna"],
  ["Leah Adler", 1830, "Grodno"],
  ["Jacob Katz", 1821, "Vilna"],
  ["Rachel Weiss", 1828, "Vilna"],
  ["Hirsch Rosen", 1825, "Kovno"],
  ["Malka Klein", 1832, "Kovno"],
  ["Eli Stein", 1830, "Kovno"],
  ["Dina Blum", 1833, "Kovno"],
  ["Sarah Levin", 1913, "New York", 1, 2],
  ["Ben Cohen", 1936, "New York", 0],
  ["Clara Cohen", 1939, "New York", 0],
];
export const exampleTree = demoRows.map(
  ([name, born, place, ...parents], id) => ({
    id: String(id),
    name,
    born,
    place,
    parents: parents.map((key) => ({
      id: String(key),
      kind: "recorded parent",
    })),
  }),
);
