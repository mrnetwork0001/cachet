import type { Metadata } from "next";
import { Suspense } from "react";
import { ClaimClient } from "./ClaimClient";

export const metadata: Metadata = { title: "Claim GNOT sent to your email · Cachet" };

async function Claim({ params }: { params: PageProps<"/claim/[id]">["params"] }) {
  const { id } = await params;
  return <ClaimClient id={Number.parseInt(id, 10)} />;
}

export default function ClaimPage({ params }: PageProps<"/claim/[id]">) {
  return (
    <Suspense fallback={<p className="text-ink-soft">Opening the envelope…</p>}>
      <Claim params={params} />
    </Suspense>
  );
}
