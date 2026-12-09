"use client";

import { useState } from "react";
import { CheckIcon } from "@/components/Icons";

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`paper-card p-6 ${className}`}>{children}</div>;
}

export function Button({
  children,
  onClick,
  disabled,
  variant = "wax",
  type = "button",
  className = "",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: "wax" | "ink" | "ghost";
  type?: "button" | "submit";
  className?: string;
}) {
  const styles = {
    wax: "bg-wax text-white hover:bg-wax-dark shadow-[inset_0_-2px_0_rgba(0,0,0,.25)]",
    ink: "bg-ink text-paper hover:bg-black",
    ghost: "border border-line bg-white/70 hover:bg-white",
  }[variant];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
    >
      {children}
    </button>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="rounded-lg border border-line bg-white px-3 py-1.5 text-sm hover:bg-paper-2"
    >
      {done ? (
        <span className="inline-flex items-center gap-1">
          Copied <CheckIcon size={14} className="text-ok" />
        </span>
      ) : (
        label
      )}
    </button>
  );
}

export function Notice({ kind = "info", children }: { kind?: "info" | "warn" | "error" | "ok"; children: React.ReactNode }) {
  const s = {
    info: "border-line bg-paper-2/60",
    warn: "border-amber-300 bg-amber-50",
    error: "border-red-300 bg-red-50 text-red-900",
    ok: "border-green-300 bg-green-50 text-green-900",
  }[kind];
  return <div className={`rounded-xl border px-4 py-3 text-sm ${s}`}>{children}</div>;
}

export function Spinner() {
  return <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />;
}

export function Step({
  n,
  title,
  done,
  active,
  children,
}: {
  n: number;
  title: string;
  done?: boolean;
  active?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className={`relative pl-12 ${active || done ? "" : "opacity-50"}`}>
      <span
        className={`absolute left-0 top-0 flex h-8 w-8 items-center justify-center rounded-full font-serif text-sm font-semibold ${
          done ? "bg-ok text-white" : active ? "bg-wax text-white" : "border border-line bg-white text-ink-soft"
        }`}
      >
        {done ? <CheckIcon size={16} /> : n}
      </span>
      <h3 className="font-serif text-lg font-semibold leading-8">{title}</h3>
      {(active || done) && children && <div className="mt-2 space-y-3">{children}</div>}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-xs text-ink-soft">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "w-full rounded-xl border border-line bg-white px-3.5 py-2.5 outline-none focus:border-wax focus:ring-2 focus:ring-wax/15";
