export const pilotColors = [
  {
    id: 'blanco',
    label: 'Blanco',
    image: 'https://res.cloudinary.com/ds4qnoypm/image/upload/v1797721285/logo-f4-white_zetlin.webp',
  },
  {
    id: 'negro',
    label: 'Negro',
    image: 'https://res.cloudinary.com/ds4qnoypm/image/upload/v1797721285/logo-f4-black_r5fdzh.webp',
  },
] as const;

export function shouldShowCatalogPilot(development: boolean, previewFlag: string | undefined, branch: string | undefined) {
  return development || previewFlag === 'true' || Boolean(branch?.startsWith('redesign/'));
}
export function catalogImageSurface(image: string): 'ink' | 'paper' | undefined {
  const filename = image.split('?')[0].split('/').pop();
  const color = pilotColors.find((option) => option.image.split('/').pop() === filename);
  return color?.id === 'blanco' ? 'ink' : color?.id === 'negro' ? 'paper' : undefined;
}
