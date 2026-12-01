export type MdInline =
  | { type: "text"; text: string }
  | { type: "strong"; children: MdInline[] }
  | { type: "em"; children: MdInline[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; children: MdInline[] }
  | { type: "image_alt"; alt: string };

export type MdBlock =
  | { type: "paragraph"; children: MdInline[] }
  | { type: "heading"; level: 1 | 2 | 3; children: MdInline[] }
  | { type: "ul"; items: MdInline[][] }
  | { type: "ol"; items: MdInline[][] }
  | { type: "blockquote"; children: MdInline[] }
  | { type: "code_block"; language: string; code: string };

export function isSafeHttpUrl(href: string): boolean {
  try {
    const url = new URL(href);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function parseInlines(input: string): MdInline[] {
  const nodes: MdInline[] = [];
  let i = 0;

  const pushText = (text: string) => {
    if (!text) return;
    const last = nodes[nodes.length - 1];
    if (last?.type === "text") {
      last.text += text;
    } else {
      nodes.push({ type: "text", text });
    }
  };

  while (i < input.length) {
    if (input[i] === "`") {
      const end = input.indexOf("`", i + 1);
      if (end > i) {
        nodes.push({ type: "code", text: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    if (input.startsWith("![", i)) {
      const altEnd = input.indexOf("]", i + 2);
      const openParen = altEnd >= 0 ? input.indexOf("(", altEnd + 1) : -1;
      const closeParen = openParen >= 0 ? input.indexOf(")", openParen + 1) : -1;
      if (altEnd >= 0 && openParen === altEnd + 1 && closeParen > openParen) {
        nodes.push({ type: "image_alt", alt: input.slice(i + 2, altEnd) || "image" });
        i = closeParen + 1;
        continue;
      }
    }

    if (input[i] === "[") {
      const labelEnd = input.indexOf("]", i + 1);
      const openParen = labelEnd >= 0 ? input.indexOf("(", labelEnd + 1) : -1;
      const closeParen = openParen >= 0 ? input.indexOf(")", openParen + 1) : -1;
      if (labelEnd >= 0 && openParen === labelEnd + 1 && closeParen > openParen) {
        const label = input.slice(i + 1, labelEnd);
        const href = input.slice(openParen + 1, closeParen).trim();
        if (isSafeHttpUrl(href)) {
          nodes.push({
            type: "link",
            href,
            children: parseInlines(label),
          });
        } else {
          pushText(label);
        }
        i = closeParen + 1;
        continue;
      }
    }

    if (input.startsWith("**", i)) {
      const end = input.indexOf("**", i + 2);
      if (end > i) {
        nodes.push({ type: "strong", children: parseInlines(input.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }

    if (input[i] === "*" || input[i] === "_") {
      const marker = input[i];
      const end = input.indexOf(marker, i + 1);
      if (end > i) {
        nodes.push({ type: "em", children: parseInlines(input.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }

    if (input[i] === "<") {
      const end = input.indexOf(">", i + 1);
      if (end > i) {
        pushText(input.slice(i, end + 1));
        i = end + 1;
        continue;
      }
    }

    pushText(input[i]);
    i += 1;
  }

  return nodes;
}

export function parseNoteMarkdown(source: string): MdBlock[] {
  const normalized = source.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const blocks: MdBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith("```")) {
      const language = line.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      blocks.push({
        type: "code_block",
        language,
        code: codeLines.join("\n"),
      });
      if (i < lines.length) i += 1;
      continue;
    }

    if (/^#{1,3}\s+/.test(line)) {
      const match = /^(#{1,3})\s+(.*)$/.exec(line);
      if (match) {
        const level = Math.min(match[1].length, 3) as 1 | 2 | 3;
        blocks.push({
          type: "heading",
          level,
          children: parseInlines(match[2]),
        });
        i += 1;
        continue;
      }
    }

    if (/^>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({
        type: "blockquote",
        children: parseInlines(quoteLines.join(" ")),
      });
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const items: MdInline[][] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(parseInlines(lines[i].replace(/^\s*[-*]\s+/, "")));
        i += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items: MdInline[][] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(parseInlines(lines[i].replace(/^\s*\d+\.\s+/, "")));
        i += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    if (line.trim().length === 0) {
      i += 1;
      continue;
    }

    const para: string[] = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim().length > 0 &&
      !lines[i].startsWith("```") &&
      !/^#{1,3}\s+/.test(lines[i]) &&
      !/^>\s?/.test(lines[i]) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      para.push(lines[i]);
      i += 1;
    }
    blocks.push({ type: "paragraph", children: parseInlines(para.join("\n")) });
  }

  return blocks;
}
