import { ViewTransition } from "react";

/** Remounts on every page change, so the new page eases in while the old one fades out. */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}
