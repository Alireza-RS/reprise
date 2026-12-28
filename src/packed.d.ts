/** The bytes of a long file, fetched and unpacked when they are asked for (build/packed.ts, build/parts.ts). Rejects where they cannot be had. */
declare module '*?packed' {
  const bytes: () => Promise<Uint8Array>;
  export default bytes;
}
