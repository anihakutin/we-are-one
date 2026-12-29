// A deliberately bounded preview. No imported assertion can carry approval.
export function readGedcom(text) {
  const people = new Map(),
    families = [],
    warnings = [];
  let current, event;
  for (const [i, line] of text
    .replace(/^\uFEFF/, "")
    .split(/\r\n?|\n/)
    .entries()) {
    if (!line.trim()) continue;
    const parts = /^(\d+)\s+(?:(@[^@\s]+@)\s+)?([\w]+)(?:\s+(.*))?$/.exec(
      line.trim(),
    );
    if (!parts) throw Error("Unreadable GEDCOM line " + (i + 1));
    const [, level, id, tag, value = ""] = parts;
    if (level === "0") {
      current = null;
      event = null;
      if (tag === "INDI") {
        if (!id || people.has(id))
          throw Error("Missing or duplicate person ID on line " + (i + 1));
        current = { id, name: "", birth: "", death: "" };
        people.set(id, current);
      }
      if (tag === "FAM") {
        current = { parents: [], children: [] };
        families.push(current);
      }
    } else if (current?.parents && level === "1") {
      if (["HUSB", "WIFE"].includes(tag)) current.parents.push(value);
      if (tag === "CHIL") current.children.push(value);
    } else if (current?.id) {
      if (level === "1") {
        event = tag;
        if (tag === "NAME" && !current.name)
          current.name = value.replaceAll("/", "");
      }
      if (level === "2" && tag === "DATE" && ["BIRT", "DEAT"].includes(event))
        current[event === "BIRT" ? "birth" : "death"] = value;
    }
  }
  if (!people.size)
    throw Error("No GEDCOM individuals found. Use a UTF-8 GEDCOM file.");
  const links = [],
    seen = new Set();
  for (const family of families)
    for (const parent of family.parents)
      for (const child of family.children) {
        if (!people.has(parent) || !people.has(child) || parent === child) {
          warnings.push("Invalid family reference " + parent + " → " + child);
          continue;
        }
        const key = JSON.stringify([parent, child]);
        if (!seen.has(key)) {
          seen.add(key);
          links.push({ parent, child });
        }
        if (links.length > 10000)
          throw Error("Preview limited to 10,000 relationships.");
      }
  return { people: [...people.values()], links, warnings };
}
