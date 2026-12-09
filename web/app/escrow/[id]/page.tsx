import type { Metadata } from "next";
import { Suspense } from "react";
import { EscrowView } from "./EscrowView";

export const metadata: Metadata = { title: "Escrow · Cachet" };

async function View({ params }: { params: PageProps<"/escrow/[id]">["params"] }) {
  const { id } = await params;
  return <EscrowView id={Number.parseInt(id, 10)} />;
}

export default function EscrowIdPage({ params }: PageProps<"/escrow/[id]">) {
  return (
    <Suspense fallback={<p className="text-ink-soft">Opening the escrow…</p>}>
      <View params={params} />
    </Suspense>
  );
}
