import type { Metadata } from "next";
import { FaucetClient } from "./FaucetClient";

export const metadata: Metadata = {
  title: "Edu faucet · Cachet",
  description: "1 GNOT a week for anyone with a verified university email, gated on chain by a Cachet domain badge.",
};

export default function Page() {
  return (
    <div className="space-y-10">
      <header className="max-w-3xl">
        <p className="mb-2 font-mono text-[11px] tracking-[0.16em] text-wax uppercase">Edu faucet</p>
        <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">1 GNOT a week for students</h1>
        <p className="mt-3 text-ink-soft">
          A faucet only verified students and staff can use. It is a separate realm that asks Cachet one question before paying: does
          this address hold a badge for a university domain? No sign-up, no form, no captcha.
        </p>
      </header>
      <FaucetClient />
    </div>
  );
}
