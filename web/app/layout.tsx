import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Space_Grotesk } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { WalletProvider, ConnectButton } from "@/components/wallet";
import { BlockChip } from "@/components/Live";
import { HeaderActions, MobileTabs, NavLinks } from "@/components/Nav";
import { Mark } from "@/components/Mark";
import { config } from "@/lib/config";

const grotesk = Space_Grotesk({ variable: "--font-grotesk", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(config.site),
  title: "Cachet: send GNOT to any email, gate realms by domain",
  description:
    "Send GNOT to any email address and let any Gno realm gate access by a real internet domain, proven with DKIM signatures checked inside GnoVM.",
};

// viewport-fit=cover lets the phone tab bar sit above the home indicator.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#07090b" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${grotesk.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <WalletProvider>
          <header className="sticky top-0 z-20 border-b border-line/70 bg-paper/80 backdrop-blur-md">
            {/* Half the side space of the 7xl column: (100vw - 1280px)/2 + 20px, halved. */}
            <nav className="mx-auto flex max-w-[calc(50vw+660px)] items-center gap-6 px-5 py-3 lg:grid lg:grid-cols-[1fr_auto_1fr]">
              <Link href="/" className="flex shrink-0 items-center gap-2.5 text-lg font-semibold tracking-tight">
                <Mark size={26} className="text-wax" />
                Cachet
              </Link>
              <NavLinks className="hidden gap-5 lg:flex" />
              <div className="ml-auto flex items-center gap-3 lg:justify-self-end">
                <HeaderActions>
                  <BlockChip />
                  <ConnectButton />
                </HeaderActions>
              </div>
            </nav>
          </header>
          <main className="mx-auto w-full max-w-[calc(75%+16rem)] flex-1 px-5 py-10">{children}</main>
          <footer className="border-t border-line/70 pb-[calc(64px+env(safe-area-inset-bottom))] lg:pb-0">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-8 font-mono text-xs text-ink-soft">
              <span className="flex items-center gap-2">
                <Mark size={16} className="text-ink-soft" />
                Cachet · DKIM verified inside GnoVM · {config.chainName}
              </span>
              <span className="flex gap-4">
                <a className="hover:text-ink" href={config.gnoweb + "/" + config.pkg.replace("gno.land/", "")}>
                  realm
                </a>
                <a className="hover:text-ink" href={config.github}>
                  github
                </a>
                <span>not affiliated with Gno.land or NewTendermint</span>
              </span>
            </div>
          </footer>
          <MobileTabs />
        </WalletProvider>
      </body>
    </html>
  );
}
