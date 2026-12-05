import type { ReactNode } from "react";

// Gemini answers in light Markdown. This turns the parts it uses (paragraphs, "-"/"*"/"1." bullets one level
// deep, **bold**, # headings) into real elements and drops any other Markdown symbols, so visitors never see raw syntax.

type Item = { text: string; children: string[] };
type Block = { kind: "paragraph"; text: string } | { kind: "heading"; text: string } | { kind: "list"; items: Item[] };

const BULLET = /^(\s*)(?:[-*•+]|\d+[.)])\s+(.*)$/;
const HEADING = /^#{1,6}\s+(.*)$/;

function parse(text: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: Item[] | null = null;

  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ kind: "paragraph", text: paragraph.join(" ") });
    paragraph = [];
  };

  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.replace(/\t/g, "  ");
    if (!line.trim()) {
      flushParagraph();
      continue;
    }
    const bullet = BULLET.exec(line);
    if (bullet) {
      flushParagraph();
      if (!list) {
        list = [];
        blocks.push({ kind: "list", items: list });
      }
      const nested = bullet[1].length >= 2 && list.length > 0;
      if (nested) list[list.length - 1].children.push(bullet[2]);
      else list.push({ text: bullet[2], children: [] });
      continue;
    }
    list = null;
    const heading = HEADING.exec(line.trim());
    if (heading) {
      flushParagraph();
      blocks.push({ kind: "heading", text: heading[1] });
    } else {
      paragraph.push(line.trim());
    }
  }
  flushParagraph();
  return blocks;
}

// **bold** becomes <strong>; stray *, _ emphasis marks and `backticks` are removed.
function inline(text: string): ReactNode[] {
  return text.split(/\*\*(.+?)\*\*/g).map((part, index) => {
    const clean = part.replace(/[*`]/g, "").replace(/(^|\s)_(\S.*?\S|\S)_(?=\s|$|[.,;:!?])/g, "$1$2");
    return index % 2 === 1 ? (
      <strong key={index} className="font-semibold">
        {clean}
      </strong>
    ) : (
      clean
    );
  });
}

export function FormattedReply({ text }: { text: string }) {
  return (
    <div className="space-y-2">
      {parse(text).map((block, index) => {
        if (block.kind === "paragraph") return <p key={index}>{inline(block.text)}</p>;
        if (block.kind === "heading")
          return (
            <p key={index} className="font-semibold">
              {inline(block.text)}
            </p>
          );
        return (
          <ul key={index} className="list-disc space-y-1.5 pl-5 marker:text-accent">
            {block.items.map((item, i) => (
              <li key={i}>
                {inline(item.text)}
                {item.children.length > 0 && (
                  <ul className="mt-1 list-[circle] space-y-1 pl-4 text-muted marker:text-muted">
                    {item.children.map((child, j) => (
                      <li key={j}>{inline(child)}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        );
      })}
    </div>
  );
}
