import { describe, expect, it } from "vitest";
import { isSafeHttpUrl, parseNoteMarkdown } from "./markdown";

describe("NOTE-12 basic markdown", () => {
  it("parses headings, emphasis, lists, quote, code, and safe links", () => {
    const blocks = parseNoteMarkdown(
      [
        "# Title",
        "",
        "Hello **bold** and *italic* with `code`.",
        "",
        "- one",
        "- two",
        "",
        "1. first",
        "2. second",
        "",
        "> quoted",
        "",
        "```ts",
        "const x = 1;",
        "```",
        "",
        "See [docs](https://example.com/path).",
      ].join("\n"),
    );

    expect(blocks[0]).toMatchObject({ type: "heading", level: 1 });
    expect(blocks.some((b) => b.type === "paragraph")).toBe(true);
    expect(blocks.some((b) => b.type === "ul")).toBe(true);
    expect(blocks.some((b) => b.type === "ol")).toBe(true);
    expect(blocks.some((b) => b.type === "blockquote")).toBe(true);
    const code = blocks.find((b) => b.type === "code_block");
    expect(code).toMatchObject({
      type: "code_block",
      language: "ts",
      code: "const x = 1;",
    });
    const paragraph = blocks.find(
      (b) => b.type === "paragraph" && b.children.some((c) => c.type === "link"),
    );
    expect(paragraph).toBeTruthy();
  });
});

describe("NOTE-13 unsafe content", () => {
  it("keeps HTML as text and rejects dangerous link protocols", () => {
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("https://ok.example")).toBe(true);

    const blocks = parseNoteMarkdown(
      'Click [x](javascript:alert(1)) and <script>alert(1)</script> ![cat](https://x/y.png)',
    );
    const paragraph = blocks.find((b) => b.type === "paragraph");
    expect(paragraph?.type).toBe("paragraph");
    if (paragraph?.type !== "paragraph") return;

    expect(paragraph.children.some((c) => c.type === "link")).toBe(false);
    expect(
      paragraph.children.some(
        (c) => c.type === "text" && c.text.includes("<script>alert(1)</script>"),
      ),
    ).toBe(true);
    expect(
      paragraph.children.some((c) => c.type === "image_alt" && c.alt === "cat"),
    ).toBe(true);
  });
});
