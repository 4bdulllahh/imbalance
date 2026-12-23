import type { Metadata } from "next";
import { Practice } from "@/components/Practice";

export const metadata: Metadata = { title: "Practice | Imbalance" };

export default function PracticePage() {
  return <Practice />;
}
