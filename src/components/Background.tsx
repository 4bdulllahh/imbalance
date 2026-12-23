"use client";

import { useEffect } from "react";

export type ClientError = { at: number; message: string; where: string };

// Kept in memory for this tab, so the Dev tools page can show browser-side errors too.
const g = globalThis as unknown as { imbalanceClientErrors?: ClientError[] };
export const clientErrors = () => (g.imbalanceClientErrors ??= []);

function record(where: string, message: string) {
  const list = clientErrors();
  list.push({ at: Date.now(), where, message: message.slice(0, 2000) });
  if (list.length > 50) list.splice(0, list.length - 50);
}

/**
 * Invisible helper mounted once in the layout: records browser errors for the Dev tools page.
 */
export function Background() {
  useEffect(() => {
    const onError = (e: ErrorEvent) =>
      record("window", `${e.message} at ${e.filename}:${e.lineno}`);
    const onRejection = (e: PromiseRejectionEvent) =>
      record(
        "promise",
        e.reason instanceof Error
          ? `${e.reason.message}\n${e.reason.stack ?? ""}`
          : String(e.reason),
      );
    // Console errors include React's warnings, like the style one from before.
    const original = console.error;
    console.error = (...args: unknown[]) => {
      record(
        "console",
        args
          .map((a) => (a instanceof Error ? (a.stack ?? a.message) : String(a)))
          .join(" "),
      );
      original(...args);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      console.error = original;
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
