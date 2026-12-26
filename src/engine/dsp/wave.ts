// Bare samples as a file that any player can open (WAV).

/** What a player has to be told about bare samples: whether they are whole numbers (1) or not (3), and how large each is. */
export interface Wave {
  form: 1 | 3;
  channels: number;
  bits: number;
}

/** What tells a player what follows: 44 bytes before the samples themselves. */
export function headOfWave(
  { form, channels, bits }: Wave,
  hz: number,
  bytes: number,
): Uint8Array<ArrayBuffer> {
  const head = new Uint8Array(44);
  const write = new DataView(head.buffer);
  const wide = (channels * bits) / 8;
  const text = (at: number, letters: string) =>
    head.set(
      [...letters].map((letter) => letter.charCodeAt(0)),
      at,
    );
  text(0, 'RIFF');
  write.setUint32(4, 36 + bytes, true);
  text(8, 'WAVEfmt ');
  write.setUint32(16, 16, true);
  write.setUint16(20, form, true);
  write.setUint16(22, channels, true);
  write.setUint32(24, hz, true);
  write.setUint32(28, hz * wide, true);
  write.setUint16(32, wide, true);
  write.setUint16(34, bits, true);
  text(36, 'data');
  write.setUint32(40, bytes, true);
  return head;
}
