"use client";

// The site's top links, styled as paths, with the current section lit.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";

export const links = [
  { href: "/send", label: "send" },
  { href: "/badge", label: "badge" },
  { href: "/vault", label: "vault" },
  { href: "/escrow", label: "escrow" },
  { href: "/id", label: "profiles" },
  { href: "/verify", label: "verify" },
  { href: "/keys", label: "keys" },
  { href: "/faucet", label: "faucet" },
  { href: "/integrate", label: "integrate" },
];

export function NavLinks({ className = "" }: { className?: string }) {
  // The current path is request data, so it sits behind Suspense; until it
  // resolves the links render with none lit.
  return (
    <Suspense fallback={<Links path="" className={className} />}>
      <Current className={className} />
    </Suspense>
  );
}

function Current({ className }: { className: string }) {
  return <Links path={usePathname()} className={className} />;
}

function Links({ path, className }: { path: string; className: string }) {
  return (
    <div className={`font-mono text-[13px] ${className}`}>
      {links.map((l) => {
        const on = path === l.href || path.startsWith(l.href + "/");
        return (
          <Link key={l.href} href={l.href} className={`shrink-0 transition ${on ? "text-wax" : "text-ink-soft hover:text-ink"}`}>
            /{l.label}
          </Link>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- phone tab bar

// On phones the top links become an app-style tab bar: the four tools people
// use most, and "More" for the rest. Hidden from lg up, where the header shows
// every link.

const TABS = [
  { href: "/send", label: "Send", icon: <SendGlyph /> },
  { href: "/badge", label: "Badge", icon: <BadgeGlyph /> },
  { href: "/vault", label: "Vault", icon: <VaultGlyph /> },
  { href: "/escrow", label: "Escrow", icon: <EscrowGlyph /> },
];

const MORE = [
  { href: "/id", label: "Profiles", note: "Look up any address's badge and activity" },
  { href: "/verify", label: "Verify an email", note: "Check any .eml's DKIM signature, free" },
  { href: "/faucet", label: "Edu faucet", note: "1 GNOT a week for university badges" },
  { href: "/keys", label: "Key registry", note: "The provider keys proofs are checked against" },
  { href: "/integrate", label: "Integrate", note: "Gate your realm by email domain" },
  { href: "/send/airdrop", label: "Airdrop", note: "Pay a whole list of inboxes at once" },
];

export function MobileTabs() {
  return (
    <Suspense fallback={<Tabs path="" />}>
      <CurrentTabs />
    </Suspense>
  );
}

function CurrentTabs() {
  return <Tabs path={usePathname()} />;
}

function Tabs({ path }: { path: string }) {
  const [open, setOpen] = useState(false);
  const [shownFor, setShownFor] = useState(path);
  if (shownFor !== path) {
    // Navigating closes the sheet.
    setShownFor(path);
    setOpen(false);
  }
  const on = (href: string) => path === href || path.startsWith(href + "/");
  const moreOn = !TABS.some((t) => on(t.href)) && MORE.some((m) => on(m.href));

  return (
    <div className="lg:hidden">
      {open && (
        <div className="fixed inset-0 z-30" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" />
          <div
            className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-line bg-paper-2 px-5 pt-3 pb-[calc(76px+env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" />
            <ul className="divide-y divide-line/70">
              {MORE.map((m) => (
                <li key={m.href}>
                  <Link href={m.href} className="flex items-center justify-between gap-4 py-3.5" onClick={() => setOpen(false)}>
                    <span>
                      <span className={`block font-medium ${on(m.href) ? "text-wax" : "text-ink"}`}>{m.label}</span>
                      <span className="block text-sm text-ink-soft">{m.note}</span>
                    </span>
                    <span className="font-mono text-xs text-ink-soft">{m.href}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {TABS.map((t) => (
            <TabItem key={t.href} href={t.href} label={t.label} active={on(t.href)}>
              {t.icon}
            </TabItem>
          ))}
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className={`relative flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium tracking-wide ${open || moreOn ? "text-wax" : "text-ink-soft"}`}
          >
            {(open || moreOn) && <span className="absolute top-0 h-0.5 w-9 rounded-full bg-wax" />}
            <MoreGlyph />
            More
          </button>
        </div>
      </nav>
    </div>
  );
}

function TabItem({ href, label, active, children }: { href: string; label: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`relative flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium tracking-wide ${active ? "text-wax" : "text-ink-soft"}`}
    >
      {active && <span className="absolute top-0 h-0.5 w-9 rounded-full bg-wax" />}
      {children}
      {label}
    </Link>
  );
}

function Glyph({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width={23} height={23} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}
function SendGlyph() {
  return (
    <Glyph>
      <path d="M21 3 10.5 13.5" />
      <path d="M21 3 14.5 21l-4-7.5L3 9.5 21 3Z" />
    </Glyph>
  );
}
function BadgeGlyph() {
  return (
    <Glyph>
      <circle cx="12" cy="10" r="6.5" />
      <path d="M14.2 7.9a3 3 0 1 0 0 4.2" />
      <path d="m8.5 15.5-1.5 6 5-2.5 5 2.5-1.5-6" />
    </Glyph>
  );
}
function VaultGlyph() {
  return (
    <Glyph>
      <rect x="3" y="4" width="18" height="15" rx="2.5" />
      <circle cx="12" cy="11.5" r="3.5" />
      <path d="M12 8v1.2M12 13.8V15M8.5 11.5h1.2M14.3 11.5h1.2M6 19v2M18 19v2" />
    </Glyph>
  );
}
function EscrowGlyph() {
  return (
    <Glyph>
      <path d="M12 3v18M7 21h10M4 7h16" />
      <path d="M4 7 1.5 13a3 3 0 0 0 5 0L4 7ZM20 7l-2.5 6a3 3 0 0 0 5 0L20 7Z" />
    </Glyph>
  );
}
function MoreGlyph() {
  return (
    <Glyph>
      <path d="M4 7h16M4 12h16M4 17h10" />
    </Glyph>
  );
}

// ---------------------------------------------------------------- header actions

/**
 * The header's right side. The landing page is a front door: one button into
 * the app instead of the block height and wallet, which belong to the tools.
 */
export function HeaderActions({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<OpenApp />}>
      <CurrentActions>{children}</CurrentActions>
    </Suspense>
  );
}

function CurrentActions({ children }: { children: React.ReactNode }) {
  return usePathname() === "/" ? <OpenApp /> : <>{children}</>;
}

function OpenApp() {
  return (
    <Link href="/send" className="rounded-full bg-wax px-4 py-1.5 text-sm font-semibold text-paper hover:bg-wax-dark">
      Open the app
    </Link>
  );
}
