"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, Notice, inputCls } from "@/components/ui";
import { useWallet } from "@/components/wallet";
import { isAddress } from "@/lib/profile";

export function Lookup() {
  const router = useRouter();
  const { address } = useWallet();
  const [q, setQ] = useState("");
  const addr = q.trim();
  const bad = addr.length > 0 && !isAddress(addr);
  return (
    <Card className="max-w-2xl space-y-4">
      <form
        className="flex gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (isAddress(addr)) router.push(`/id/${addr}`);
        }}
      >
        <input className={`${inputCls} font-mono`} placeholder="g1…" value={q} onChange={(e) => setQ(e.target.value)} spellCheck={false} />
        <Button type="submit" disabled={!isAddress(addr)}>
          Look up
        </Button>
      </form>
      {bad && <Notice kind="error">That isn&apos;t a Gno.land address (g1 followed by 38 characters).</Notice>}
      {address && (
        <p className="text-sm text-ink-soft">
          Or open <a className="underline" href={`/id/${address}`}>your own page</a>.
        </p>
      )}
    </Card>
  );
}
