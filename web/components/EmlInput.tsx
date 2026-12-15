"use client";

import { useRef, useState } from "react";
import { readEml } from "@/lib/eml";
import { EnvelopeIcon } from "@/components/Icons";

/** Accepts an .eml by drag-and-drop, file picker, or pasted raw source. */
export function EmlInput({
  onLoad,
  note = "Read in your browser. Only signed headers are ever sent.",
}: {
  onLoad: (raw: string, name: string) => void;
  note?: string;
}) {
  const [over, setOver] = useState(false);
  const [paste, setPaste] = useState(false);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const take = async (f: File | undefined) => {
    if (!f) return;
    onLoad(await readEml(f), f.name);
  };

  return (
    <div className="space-y-2">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          take(e.dataTransfer.files[0]);
        }}
        onClick={() => input.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
          over ? "border-wax bg-wax/5" : "border-line bg-paper-2/60 hover:bg-line/60"
        }`}
      >
        <EnvelopeIcon size={40} className="text-ink" />
        <span className="mt-2 font-medium">Drop your .eml here, or click to choose</span>
        <span className="mt-1 text-xs text-ink-soft">{note}</span>
        <input
          ref={input}
          type="file"
          accept=".eml,message/rfc822,text/plain"
          className="hidden"
          onChange={(e) => {
            take(e.target.files?.[0]);
            e.target.value = ""; // so choosing the same file again (after a fix elsewhere) reloads it
          }}
        />
      </div>
      <button type="button" className="text-sm text-ink-soft underline" onClick={() => setPaste(!paste)}>
        {paste ? "Hide" : "Or paste the raw message source"}
      </button>
      {paste && (
        <div className="space-y-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
            placeholder="Delivered-To: …&#10;DKIM-Signature: v=1; a=rsa-sha256; …"
            className="mono-block w-full rounded-xl border border-line bg-paper-2 p-3"
          />
          <button
            type="button"
            className="rounded-lg bg-ink px-3 py-1.5 text-sm text-paper disabled:opacity-50"
            disabled={!text.trim()}
            onClick={() => onLoad(text, "pasted source")}
          >
            Use pasted source
          </button>
        </div>
      )}
    </div>
  );
}

export function HowToDownload() {
  return (
    <details className="rounded-xl border border-line bg-paper-2/60 px-4 py-3 text-sm">
      <summary className="cursor-pointer font-medium">How do I get the .eml file?</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-soft">
        <li>
          <b>Gmail</b>: open the message → ⋮ (More) → <i>Download message</i>. Or <i>Show original</i> → <i>Copy to clipboard</i> and paste it here.
        </li>
        <li>
          <b>Outlook.com</b>: open it → ⋯ → <i>Save as</i> (or <i>View</i> → <i>View message source</i> and paste).
        </li>
        <li>
          <b>Proton Mail</b>: open it → ⋯ → <i>Export</i> (or <i>View headers</i> and paste).
        </li>
        <li>
          <b>Apple Mail</b>: select it → <i>File</i> → <i>Save As…</i> → format <i>Raw Message Source</i>.
        </li>
      </ul>
      <p className="mt-2 text-ink-soft">
        Use the copy in your <b>Sent</b> folder or the one that arrived in your inbox: both carry the signature.
      </p>
    </details>
  );
}
