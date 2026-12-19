import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogImageSurface, pilotColors, shouldShowCatalogPilot } from '../src/lib/catalogPilot.ts';
import { legacyCatalogUrl } from '../src/lib/storefrontRoutes.ts';

test('solo los accesos antiguos de catálogo se llevan desde la portada al catálogo', () => {
  const page = (query) => new URL(query, 'https://example.test/');
  assert.equal(legacyCatalogUrl(page('/')), null);
  assert.equal(legacyCatalogUrl(page('/?utm_source=ig')), null);
  assert.equal(legacyCatalogUrl(page('/?col=basicos')), '/catalogo?coleccion=basicos#catalogo');
  assert.equal(legacyCatalogUrl(page('/?filtro=favoritos')), '/catalogo?filtro=favoritos#catalogo');
  assert.equal(legacyCatalogUrl(page('/?coleccion=f4')), '/catalogo?coleccion=f4#catalogo');
});

test('el piloto está habilitado en desarrollo o vista previa del rediseño', () => {
  assert.equal(shouldShowCatalogPilot(false, undefined, 'main'), false);
  assert.equal(shouldShowCatalogPilot(false, undefined, undefined), false);
  assert.equal(shouldShowCatalogPilot(false, undefined, 'redesign/zary'), true);
  assert.equal(shouldShowCatalogPilot(true, undefined, undefined), true);
  assert.equal(shouldShowCatalogPilot(false, 'true', 'test'), true);
});

test('cada WebP del piloto usa la superficie opuesta a su color', () => {
  assert.equal(catalogImageSurface(pilotColors[0].image), 'ink');
  assert.equal(catalogImageSurface(pilotColors[1].image + '?cached=1'), 'paper');
  assert.equal(catalogImageSurface('/foto-existente.webp'), undefined);
});
