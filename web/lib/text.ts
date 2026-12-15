// The realms limit text by bytes (Go len), not by characters: "é" is 2 bytes and
// most emoji are 4, so count the same way before sending a transaction.
const enc = new TextEncoder();

export const byteLen = (s: string) => enc.encode(s).length;
