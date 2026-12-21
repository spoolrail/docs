import type { CollectionEntry } from "astro:content";

const HIGHLIGHT_RE = /<strong\s+class="text-highlight">([\s\S]*?)<\/strong>/g;
const TABS_RE = /<Tabs>([\s\S]*?)<\/Tabs>/g;
const TAB_ITEM_RE = /<TabItem\s+label="([^"]+)">([\s\S]*?)<\/TabItem>/g;
const ASIDE_OPEN_RE = /^:::(note|tip|caution|danger)(?:\[([^\]]+)\])?\s*$/;

const ASIDE_LABELS: Record<string, string> = {
  note: "Note",
  tip: "Tip",
  caution: "Caution",
  danger: "Danger",
};

export function markdownPathForId(id: string): string {
  return id === "" || id === "index" ? "/index.md" : `/${id}.md`;
}

export function renderDocMarkdown(entry: CollectionEntry<"docs">): string {
  const heading = entry.data.hero?.title ?? entry.data.title;
  const intro = entry.data.hero?.tagline
    ? unwrapHighlights(entry.data.hero.tagline)
    : entry.data.description;

  const sections = [`# ${heading}`];

  if (intro) {
    sections.push(intro);
  }

  const body = normalizeBody(entry.body ?? "");

  if (body) {
    sections.push(body);
  }

  return `${sections.join("\n\n")}\n`;
}

function normalizeBody(raw: string): string {
  const withoutImports = stripLeadingImports(raw);
  const withoutTabs = expandTabs(withoutImports);
  const withoutAsides = convertAsides(withoutTabs);

  return unwrapHighlights(withoutAsides)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function stripLeadingImports(content: string): string {
  const lines = content.split("\n");
  let index = 0;

  while (
    index < lines.length &&
    (lines[index].trim() === "" || /^import\s+/.test(lines[index]))
  ) {
    index += 1;
  }

  return lines.slice(index).join("\n");
}

function expandTabs(content: string): string {
  return content.replace(TABS_RE, (_block, inner: string) => {
    const items: string[] = [];

    for (const match of inner.matchAll(TAB_ITEM_RE)) {
      const label = match[1];
      const body = unwrapOuterDiv(dedent(match[2]));
      items.push(`#### ${label}\n\n${body}`);
    }

    return items.join("\n\n");
  });
}

function unwrapOuterDiv(content: string): string {
  const trimmed = content.trim();
  const match = trimmed.match(/^<div>\s*\n([\s\S]*?)\n\s*<\/div>$/);

  return match ? dedent(match[1]) : trimmed;
}

function dedent(content: string): string {
  const lines = content.replace(/^\n+|\n+$/g, "").split("\n");
  const indents = lines
    .filter((line) => line.trim().length > 0)
    .map((line) => line.match(/^ */)?.[0].length ?? 0);
  const minIndent = indents.length > 0 ? Math.min(...indents) : 0;

  return lines
    .map((line) => line.slice(minIndent).trimEnd())
    .join("\n")
    .trim();
}

function convertAsides(content: string): string {
  const lines = content.split("\n");
  const output: string[] = [];
  let inFence = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    if (/^```/.test(line.trim())) {
      inFence = !inFence;
      output.push(line);
      continue;
    }

    const openMatch = !inFence ? line.match(ASIDE_OPEN_RE) : null;

    if (!openMatch) {
      output.push(line);
      continue;
    }

    const bodyLines: string[] = [];
    let end = i + 1;

    while (end < lines.length && lines[end].trim() !== ":::") {
      bodyLines.push(lines[end]);
      end += 1;
    }

    if (end >= lines.length) {
      output.push(line);
      continue;
    }

    output.push(formatAside(openMatch[1], openMatch[2], bodyLines));
    i = end;
  }

  return output.join("\n");
}

function formatAside(
  kind: string,
  title: string | undefined,
  bodyLines: string[],
): string {
  const trimmed = bodyLines.join("\n").trim().split("\n");

  if (title) {
    const quoted = trimmed.map((line) => (line ? `> ${line}` : ">"));
    return [`> **${title}**`, ">", ...quoted].join("\n");
  }

  const label = ASIDE_LABELS[kind] ?? kind;
  const [first, ...rest] = trimmed;
  const quotedRest = rest.map((line) => (line ? `> ${line}` : ">"));

  return [`> **${label}:** ${first}`, ...quotedRest].join("\n");
}

function unwrapHighlights(content: string): string {
  return content.replace(HIGHLIGHT_RE, "**$1**");
}
