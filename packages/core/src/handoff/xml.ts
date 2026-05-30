/** Minimal, dependency-free XML helpers with strict escaping. */

export function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function el(tag: string, value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  return `<${tag}>${esc(String(value))}</${tag}>`;
}

export function indent(xml: string, spaces = 2): string {
  const pad = " ".repeat(spaces);
  return xml
    .split("\n")
    .map((l) => (l.trim() ? pad + l : l))
    .join("\n");
}
