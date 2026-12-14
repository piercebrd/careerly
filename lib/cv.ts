import { canonical, type Profile } from "./model";

const sections = new Map<string, keyof Profile>([
  ["profil", "summary"],
  ["profile", "summary"],
  ["summary", "summary"],
  ["presentation", "summary"],
  ["professional summary", "summary"],
  ["experience", "experience"],
  ["experiences", "experience"],
  ["experience professionnelle", "experience"],
  ["experiences professionnelles", "experience"],
  ["work experience", "experience"],
  ["professional experience", "experience"],
  ["projets", "projects"],
  ["projects", "projects"],
  ["resultats", "metrics"],
  ["results", "metrics"],
  ["achievements", "metrics"],
  ["competences", "skills"],
  ["competences techniques", "skills"],
  ["skills", "skills"],
  ["technical skills", "skills"],
  ["formation", "education"],
  ["formations", "education"],
  ["education", "education"],
  ["langues", "languages"],
  ["languages", "languages"],
]);

export function readCv(text: string): Partial<Profile> {
  const found: Partial<Profile> = {};
  const header: string[] = [];
  let section: keyof Profile | undefined;
  let inHeader = true;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^(cv|curriculum vitae|resume)$/i.test(line)) continue;
    const [label, ...rest] = line.split(":");
    const key = canonical(label);
    const field = sections.get(key);
    if (field) {
      inHeader = false;
      section = field;
    } else if (
      /^(interests|loisirs|centres d interet|references|certifications|hobbies)$/.test(
        key,
      )
    ) {
      inHeader = false;
      section = undefined;
    }
    const value = field ? rest.join(":").trim() : line;
    if (section && value)
      found[section] = [found[section], value].filter(Boolean).join("\n");
    else if (inHeader) header.push(line);
  }

  const contact = header.join("\n");
  const email = contact.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0];
  const phone = contact.match(
    /(?:\+\d{1,3}[ .-]?(?:\(0\))?|0)(?:[ ().-]?\d){9,12}\b/,
  )?.[0];
  if (email) found.email = email;
  if (phone) found.phone = phone;
  const [name, title] = header;
  if (name && /^[\p{L}’'.-]+(?: +[\p{L}’'.-]+){1,5}$/u.test(name)) {
    found.name = name;
    if (
      title &&
      title.length < 120 &&
      !/@|https?:|\d{2}|[•|]/i.test(title) &&
      title !== phone
    )
      found.title = title;
  }
  for (const line of header) {
    const city =
      line.match(/^(?:ville|location|city)\s*:\s*(.+)$/i)?.[1] ||
      (line.includes("@") && line.split(/[•|]/).at(-1)?.trim());
    if (city && /^[\p{L} ,’'-]{2,80}$/u.test(city)) found.city = city;
  }
  return found;
}
