export const catalogPath = '/catalogo';

export function legacyCatalogUrl(url: URL): string | null {
  const params = new URLSearchParams(url.search);
  const collection = params.get('coleccion') || params.get('col');

  if (!collection && params.get('filtro') !== 'favoritos') return null;

  if (collection) params.set('coleccion', collection);
  params.delete('col');
  return `${catalogPath}?${params}#catalogo`;
}
