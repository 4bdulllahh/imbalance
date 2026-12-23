import { Suspense } from "react";
import type { Metadata } from "next";
import { Catalog } from "@/components/Catalog";

export const metadata: Metadata = { title: "Skins | Imbalance" };

export default function CatalogPage() {
  // The page reads the search from the URL, so it renders in the browser.
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
      <Catalog />
    </Suspense>
  );
}
