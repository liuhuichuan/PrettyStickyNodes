import type { MdBlock, MdInline } from "../domain/markdown";
import { parseNoteMarkdown } from "../domain/markdown";

function InlineView({ nodes }: { nodes: MdInline[] }) {
  return (
    <>
      {nodes.map((node, index) => {
        switch (node.type) {
          case "text":
            return <span key={index}>{node.text}</span>;
          case "strong":
            return (
              <strong key={index}>
                <InlineView nodes={node.children} />
              </strong>
            );
          case "em":
            return (
              <em key={index}>
                <InlineView nodes={node.children} />
              </em>
            );
          case "code":
            return (
              <code key={index} className="note-md__inline-code">
                {node.text}
              </code>
            );
          case "link":
            return (
              <a
                key={index}
                className="note-md__link"
                href={node.href}
                target="_blank"
                rel="noreferrer noopener"
              >
                <InlineView nodes={node.children} />
              </a>
            );
          case "image_alt":
            return (
              <span key={index} className="note-md__image-alt">
                [{node.alt}]
              </span>
            );
          default:
            return null;
        }
      })}
    </>
  );
}

function BlockView({ block }: { block: MdBlock }) {
  switch (block.type) {
    case "heading": {
      const Tag = (`h${block.level}` as "h1" | "h2" | "h3");
      return (
        <Tag className="note-md__heading">
          <InlineView nodes={block.children} />
        </Tag>
      );
    }
    case "paragraph":
      return (
        <p className="note-md__paragraph">
          <InlineView nodes={block.children} />
        </p>
      );
    case "ul":
      return (
        <ul className="note-md__list">
          {block.items.map((item, index) => (
            <li key={index}>
              <InlineView nodes={item} />
            </li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol className="note-md__list">
          {block.items.map((item, index) => (
            <li key={index}>
              <InlineView nodes={item} />
            </li>
          ))}
        </ol>
      );
    case "blockquote":
      return (
        <blockquote className="note-md__quote">
          <InlineView nodes={block.children} />
        </blockquote>
      );
    case "code_block":
      return (
        <pre className="note-md__code">
          <code>{block.code}</code>
        </pre>
      );
    default:
      return null;
  }
}

export function NoteMarkdown({ source }: { source: string }) {
  const blocks = parseNoteMarkdown(source);
  if (blocks.length === 0) {
    return <p className="note-md__empty">No content</p>;
  }
  return (
    <div className="note-md">
      {blocks.map((block, index) => (
        <BlockView key={index} block={block} />
      ))}
    </div>
  );
}
