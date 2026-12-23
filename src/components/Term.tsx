"use client";

import { useId } from "react";
import { GLOSSARY, type GlossaryKey } from "@/lib/glossary";

/**
 * A word you can tap for a short explanation. Don't put it inside a button or a label. Uses
 * a native popover, so Esc or a tap elsewhere closes it, also inside popups.
 */
export function Term({
  k,
  children,
}: {
  k: GlossaryKey;
  children?: React.ReactNode;
}) {
  const id = `term${useId().replace(/\W/g, "")}`;
  const { word, text } = GLOSSARY[k];
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        className="cursor-help rounded underline decoration-accent decoration-dotted decoration-2 underline-offset-4 hover:text-accent focus-visible:outline-2 focus-visible:outline-accent"
        style={{ anchorName: `--${id}` } as React.CSSProperties}
      >
        {children ?? word}
      </button>
      <span
        id={id}
        popover="auto"
        role="note"
        className="term-tip pop panel w-72 p-3 text-left text-sm font-normal text-text"
        style={{ positionAnchor: `--${id}` } as React.CSSProperties}
      >
        <strong className="block text-accent">{word}</strong>
        {text}
      </span>
    </>
  );
}
