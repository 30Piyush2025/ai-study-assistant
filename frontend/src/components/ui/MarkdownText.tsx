"use client";

import React from "react";
import { cn } from "@/lib/utils";

function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold text-foreground">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
      return (
        <em key={i} className="italic opacity-90">
          {tok.slice(1, -1)}
        </em>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={i}
          className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[12px] text-primary"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

export function MarkdownText({
  content,
  className,
}: {
  content: string;
  className?: string;
}) {
  const lines = (content || "").replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let listItems: { ordered: boolean; text: string }[] = [];
  let listKey = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].ordered;
    const Tag = isOrdered ? "ol" : "ul";
    blocks.push(
      <Tag
        key={`list-${listKey++}`}
        className={cn(
          "my-2 space-y-1 pl-5",
          isOrdered ? "list-decimal" : "list-disc"
        )}
      >
        {listItems.map((it, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInline(it.text)}
          </li>
        ))}
      </Tag>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listItems[0].ordered) flushList();
      listItems.push({ ordered: false, text: bulletMatch[1] });
      return;
    }

    const numMatch = line.match(/^\d+\.\s+(.+)$/);
    if (numMatch) {
      if (listItems.length > 0 && !listItems[0].ordered) flushList();
      listItems.push({ ordered: true, text: numMatch[1] });
      return;
    }

    flushList();

    if (line.startsWith("### ")) {
      blocks.push(
        <h4 key={`h3-${idx}`} className="mt-3 mb-1 text-sm font-semibold text-foreground">
          {renderInline(line.slice(4))}
        </h4>
      );
    } else if (line.startsWith("## ")) {
      blocks.push(
        <h3 key={`h2-${idx}`} className="mt-4 mb-1.5 text-base font-bold text-foreground">
          {renderInline(line.slice(3))}
        </h3>
      );
    } else if (line.startsWith("# ")) {
      blocks.push(
        <h2 key={`h1-${idx}`} className="mt-4 mb-2 text-lg font-bold text-foreground">
          {renderInline(line.slice(2))}
        </h2>
      );
    } else {
      blocks.push(
        <p key={`p-${idx}`} className="my-1.5 leading-relaxed">
          {renderInline(line)}
        </p>
      );
    }
  });

  flushList();

  return <div className={cn("text-sm", className)}>{blocks}</div>;
}
