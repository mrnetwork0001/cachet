import type { Metadata } from "next";
import { BadgeClient } from "./BadgeClient";

export const metadata: Metadata = { title: "Get a domain badge · Cachet" };

export default function BadgePage() {
  return <BadgeClient />;
}
