const HEX: string[] = Array.from({ length: 256 }, (_, index) =>
  index.toString(16).padStart(2, '0'),
);

export function generateIdempotencyKey(): string {
  const bytes = new Uint8Array(16);
  const cryptoObj = globalThis.crypto as { getRandomValues?: (arr: Uint8Array) => Uint8Array } | undefined;

  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  // Set RFC 4122 version 4 and variant bits.
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

  return [
    HEX[bytes[0] ?? 0],
    HEX[bytes[1] ?? 0],
    HEX[bytes[2] ?? 0],
    HEX[bytes[3] ?? 0],
    '-',
    HEX[bytes[4] ?? 0],
    HEX[bytes[5] ?? 0],
    '-',
    HEX[bytes[6] ?? 0],
    HEX[bytes[7] ?? 0],
    '-',
    HEX[bytes[8] ?? 0],
    HEX[bytes[9] ?? 0],
    '-',
    HEX[bytes[10] ?? 0],
    HEX[bytes[11] ?? 0],
    HEX[bytes[12] ?? 0],
    HEX[bytes[13] ?? 0],
    HEX[bytes[14] ?? 0],
    HEX[bytes[15] ?? 0],
  ].join('');
}
