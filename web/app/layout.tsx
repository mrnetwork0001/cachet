import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { WalletProvider, ConnectButton } from "@/components/wallet";
import { config } from "@/lib/config";

const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], axes: ["opsz", "SOFT"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(config.site),
  title: "Cachet: send GNOT to any email, gate realms by domain",
  description:
    "Send GNOT to any email address and let any Gno realm gate access by a real internet domain, proven with DKIM signatures checked inside GnoVM.",
};

const links = [
  { href: "/send", label: "Send" },
  { href: "/badge", label: "Badge" },
  { href: "/vault", label: "Vault" },
  { href: "/escrow", label: "Escrow" },
  { href: "/id", label: "Profiles" },
  { href: "/verify", label: "Verify" },
  { href: "/keys", label: "Keys" },
  { href: "/integrate", label: "Integrate" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${fraunces.variable} ${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <WalletProvider>
          <header className="sticky top-0 z-20 border-b border-line/70 bg-paper/85 backdrop-blur">
            <nav className="mx-auto grid max-w-[calc(87.5%+8rem)] grid-cols-[1fr_auto_1fr] items-center gap-6 px-5 py-3">
              <Link href="/" className="flex items-center gap-2 justify-self-start font-serif text-xl font-semibold tracking-tight">
                <span className="inline-block h-6 w-6 rounded-full bg-wax shadow-[inset_0_-3px_0_#6f1111,0_1px_2px_rgba(0,0,0,.3)]" />
                Cachet
              </Link>
              <div className="hidden gap-5 text-sm text-ink-soft sm:flex">
                {links.map((l) => (
                  <Link key={l.href} href={l.href} className="hover:text-ink">
                    {l.label}
                  </Link>
                ))}
              </div>
              <div className="col-start-3 justify-self-end">
                <ConnectButton />
              </div>
            </nav>
            <div className="flex gap-4 overflow-x-auto px-5 pb-2 text-sm text-ink-soft sm:hidden [&>*:first-child]:ml-auto [&>*:last-child]:mr-auto">
              {links.map((l) => (
                <Link key={l.href} href={l.href}>
                  {l.label}
                </Link>
              ))}
            </div>
          </header>
          <main className="mx-auto w-full max-w-[calc(75%+16rem)] flex-1 px-5 py-10">{children}</main>
          <footer className="border-t border-line/70 py-8 text-center text-sm text-ink-soft">
            <p>
              DKIM verified inside GnoVM · {config.chainName} ·{" "}
              <a className="underline" href={config.gnoweb + "/" + config.pkg.replace("gno.land/", "")}>
                realm
              </a>{" "}
              ·{" "}
              <a className="underline" href={config.github}>
                source
              </a>
            </p>
            <p className="mt-1 text-xs">Not affiliated with Gno.land or NewTendermint.</p>
          </footer>
        </WalletProvider>
      </body>
    </html>
  );
}
