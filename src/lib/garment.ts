export type GarmentTone = 'black' | 'white' | 'unknown';

// La vista pública no incluye color. La foto concreta prevalece sobre el título.
export function garmentTone(image: string, name: string): GarmentTone {
  const filename = image.split(/[?#]/)[0].split('/').at(-1) ?? '';
  for (const source of [filename.replace(/%20/gi, ' '), name]) {
    const words = source.toLowerCase().split(/[^a-z]+/);
    const black = words.some(word => /^(black|negr[oa])$/.test(word));
    const white = words.some(word => /^(white|blanc[oa])$/.test(word));
    if (black && white) return 'unknown';
    if (black || white) return black ? 'black' : 'white';
  }
  return 'unknown';
}
