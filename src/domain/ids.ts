const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

/** e.g. newId('node') -> "node_k3x9fa2mqp". IDs are never shown and never reused. */
export function newId(prefix: 'prop' | 'opt' | 'node' | 'mood' | 'sim' | 'pl'): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return `${prefix}_${Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join('')}`;
}
