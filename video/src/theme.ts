import { loadFont as loadSans } from "@remotion/google-fonts/SpaceGrotesk";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";

/** Cachet's two families, as in the app: Space Grotesk and JetBrains Mono. */
export const sans = loadSans("normal", { weights: ["400", "500", "600", "700"], subsets: ["latin"] }).fontFamily;
export const mono = loadMono("normal", { weights: ["400", "500", "600"], subsets: ["latin"] }).fontFamily;

/** The app's tokens (web/app/globals.css). */
export const C = {
  bg: "#07090b",
  paper2: "#0d1115",
  line: "#1f272e",
  ink: "#e6edf0",
  inkSoft: "#8d9aa3",
  wax: "#5cf2a5",
  waxOnLight: "#0f8a52",
  bad: "#f2665c",
  badOnLight: "#c63d33",
  sealRed: "#b3261e",
};
