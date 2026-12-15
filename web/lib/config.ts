// Network settings. NEXT_PUBLIC_NETWORK picks a preset: "testnet" (Onyx, the
// default) or "mainnet" (gnoland-1). The other NEXT_PUBLIC_* variables override
// single values, e.g. to point the app at a local gnodev chain (chain id "dev").

const ADDR = "g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m";

const NETWORKS = {
  testnet: {
    chainId: "onyx-1",
    chainName: "Gno.land Onyx testnet",
    rpc: "https://rpc.onyx.testnets.gno.land:443",
    gnoweb: "https://onyx.testnets.gno.land",
  },
  mainnet: {
    chainId: "gnoland-1",
    chainName: "Gno.land",
    rpc: "https://rpc.gno.land:443",
    gnoweb: "https://gno.land",
  },
};
export const network: keyof typeof NETWORKS = process.env.NEXT_PUBLIC_NETWORK === "mainnet" ? "mainnet" : "testnet";
const preset = NETWORKS[network];

export const config = {
  chainId: process.env.NEXT_PUBLIC_CHAIN_ID ?? preset.chainId,
  chainName: process.env.NEXT_PUBLIC_CHAIN_NAME ?? preset.chainName,
  rpc: process.env.NEXT_PUBLIC_RPC ?? preset.rpc,
  gnoweb: process.env.NEXT_PUBLIC_GNOWEB ?? preset.gnoweb,
  // Test GNOT comes from the faucet; on mainnet it has to be bought.
  testnet: network === "testnet",
  faucet: "https://faucet.gno.land",
  pkg: process.env.NEXT_PUBLIC_CACHET_PKG ?? `gno.land/r/${ADDR}/cachet`,
  dkimPkg: `gno.land/p/${ADDR}/dkim`,
  faucetPkg: process.env.NEXT_PUBLIC_FAUCET_PKG ?? `gno.land/r/${ADDR}/edufaucet`,
  vaultPkg: process.env.NEXT_PUBLIC_VAULT_PKG ?? `gno.land/r/${ADDR}/vault`,
  escrowPkg: process.env.NEXT_PUBLIC_ESCROW_PKG ?? `gno.land/r/${ADDR}/escrow`,
  github: "https://github.com/mrnetwork0001/cachet",
  // Public origin, for share images and embed snippets rendered on the server.
  site:
    process.env.NEXT_PUBLIC_SITE ??
    (process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL}`
      : "https://cachet-dkim.vercel.app"),
};

export const realmUrl = (sub = "") => `${config.gnoweb}/${config.pkg.replace(/^gno\.land\//, "")}${sub ? ":" + sub : ""}`;
export const pkgUrl = (pkg: string) => `${config.gnoweb}/${pkg.replace(/^gno\.land\//, "")}`;

export const SUBJECT_PREFIX = "cachet:";
export const UGNOT = 1_000_000;
