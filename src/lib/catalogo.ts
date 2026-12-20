import { supabase, isSupabaseConfigured } from './supabase';
import type { TarjetaPoleraProps } from '../components/catalogo/TarjetaPolera';

export async function loadCatalog(headers: Headers) {
  // Carga de productos directamente desde la base de datos de Supabase
  let products: TarjetaPoleraProps[] = [];
  let collections: Array<{ id: string; nombre: string; slug: string }> = [];

  if (isSupabaseConfigured) {
    try {
      // 1. Obtener versión del catálogo si está configurada
      const { data: cfg } = await supabase
        .from('configuracion')
        .select('catalogo_version')
        .limit(1)
        .maybeSingle();

      if (cfg?.catalogo_version) {
        headers.set('X-Catalogo-Version', String(cfg.catalogo_version));
        headers.set('ETag', `W/"cat-${cfg.catalogo_version}"`);
      }

      // 2. Obtener productos activos de la vista pública
      const { data: dbProducts, error: pError } = await supabase
        .from('vw_catalogo_publico')
        .select('*')
        .limit(100);

      // 3. Obtener todas las imágenes registradas para cada prenda en la galería
      const { data: dbAllImages } = await supabase
        .from('imagen')
        .select('producto_id, url_imagen, orden')
        .order('orden', { ascending: true });

      const imagesByProd = new Map<string, string[]>();
      if (dbAllImages && dbAllImages.length > 0) {
        dbAllImages.forEach((img: any) => {
          if (img.producto_id && img.url_imagen && typeof img.url_imagen === 'string' && img.url_imagen.trim().length > 0) {
            const list = imagesByProd.get(img.producto_id) || [];
            if (!list.includes(img.url_imagen.trim())) {
              list.push(img.url_imagen.trim());
              imagesByProd.set(img.producto_id, list);
            }
          }
        });
      }

      if (!pError && dbProducts && dbProducts.length > 0) {
        products = dbProducts.map((p) => {
          const stockPorTalla: Record<string, number> = {};
          if (p.atributos && typeof p.atributos === 'object') {
            Object.entries(p.atributos).forEach(([k, v]) => {
              const match = k.toLowerCase().match(/^stock_([a-z0-9]+)$/);
              if (match) {
                const sizeKey = match[1].toUpperCase();
                stockPorTalla[sizeKey] = parseInt(String(v), 10) || 0;
              }
            });
          }

          const tallasConStock = Object.keys(stockPorTalla);
          const tallasFinal = tallasConStock.length > 0
            ? tallasConStock
            : (p.tallas && p.tallas.length > 0 ? p.tallas : ['S', 'M', 'L', 'XL']);

          const stockCalculado = Object.keys(stockPorTalla).length > 0
            ? Object.values(stockPorTalla).reduce((a, b) => a + b, 0)
            : Number(p.stock_disponible || 0);

          // Sanitización para el público: transmitir solo disponibilidad binaria (1 disponible, 0 agotado)
          const disponibilidadPorTalla: Record<string, number> = {};
          Object.entries(stockPorTalla).forEach(([t, qty]) => {
            disponibilidadPorTalla[t] = qty > 0 ? 1 : 0;
          });
          const stockDisponibleBinario = Math.max(Number(p.stock_disponible || 0), stockCalculado) > 0 ? 1 : 0;

          // Consolidación completa de imágenes para permitir ver todas las prendas
          const rawImgs = imagesByProd.get(p.id_producto) || [];
          const candidateImgs = [
            ...rawImgs,
            p.imagen_portada,
            p.imagen_dorsal,
          ].filter((u): u is string => typeof u === 'string' && u.trim().length > 0 && !u.includes('zairen_logo_oficial_nehjev'));
          const finalImages = candidateImgs.length > 0
            ? Array.from(new Set(candidateImgs))
            : [p.imagen_portada || '/brand/zairen-isotipo-claro.svg'];

          return {
            id: p.id_producto,
            slug: p.slug,
            nombre: p.nombre,
            precio: Number(p.precio_venta),
            coleccion: p.coleccion || 'General',
            coleccionSlug: p.coleccion_slug || (p.coleccion ? p.coleccion.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') : 'general'),
            idColeccion: p.id_coleccion,
            descripcion: p.descripcion || '',
            subtitulo: p.descripcion || '100% Algodón Calidad Premium',
            imagen: finalImages[0],
            imagenDorsal: finalImages[1] || p.imagen_dorsal,
            imagenes: finalImages,
            tallas: tallasFinal,
            stockPorTalla: Object.keys(disponibilidadPorTalla).length > 0 ? disponibilidadPorTalla : undefined,
            stockDisponible: stockDisponibleBinario,
            esPrioritario: Boolean(p.es_prioritario),
            estadoComercial: p.estado_comercial || 'ninguno',
          };
        });
      }

      const { data: dbCols, error: cError } = await supabase
        .from('coleccion')
        .select('id, nombre, slug')
        .eq('activa', true)
        .order('orden', { ascending: true });

      if (!cError && dbCols && dbCols.length > 0) {
        // Filtrar para mostrar unicamente colecciones que tengan productos activos
        collections = dbCols.filter((col) => {
          const colSlugNorm = (col.slug || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          const colNameNorm = (col.nombre || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          return products.some((prod) => {
            const prodColNorm = (prod.coleccion || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            const prodSlugNorm = ((prod as any).coleccionSlug || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            return (
              (prod as any).idColeccion === col.id ||
              prodColNorm === colNameNorm ||
              prodSlugNorm === colSlugNorm
            );
          });
        });
      }
    } catch (e) {
      console.warn('Error al cargar catálogo desde Supabase:', e);
    }
  }
  return { products, collections };
}
