import React, { useState, useEffect, useRef } from 'react';
import { toast } from '@/lib/toast';
import { MatrizStock, type StockBySize } from './MatrizStock';
import { uploadImageToCloudinary } from '../../../lib/imageUploader';
import { supabase } from '../../../lib/supabase';
import { MediaLibraryModal } from './MediaLibraryModal';

export interface InventarioItem {
  id: string;
  sku: string;
  nombre: string;
  slug: string;
  coleccion: string;
  seccion?: string;
  tipo?: string;
  precio: number;
  costo: number;
  stock: StockBySize;
  tejido?: string;
  construccion?: string;
  estampado?: string;
  imagen: string;
  imagenDorsal?: string;
  imagenes?: string[];
  estadoComercial?: 'nuevo' | 'disponible' | 'preventa' | 'oferta' | 'agotado';
  tallas?: string[];
  descripcion?: string;
  publicado: boolean;
  destacado: boolean;
}

interface ProductoEditorProps {
  product: InventarioItem | null;
  onSave: (item: InventarioItem) => void;
  onClose: () => void;
}

export function ProductoEditor({ product, onSave, onClose }: ProductoEditorProps) {
  const [sku, setSku] = useState(
    product?.sku || `ZRN-${Date.now().toString(36).slice(-4).toUpperCase()}`
  );
  const [nombre, setNombre] = useState(product?.nombre || '');
  const [coleccion, setColeccion] = useState(product?.coleccion || '');
  const [seccionNueva, setSeccionNueva] = useState('');
  const [tipo, setTipo] = useState(product?.tipo || 'Polera');
  const [tipoNuevo, setTipoNuevo] = useState('');
  const [precio, setPrecio] = useState<number | ''>(
    typeof product?.precio === 'number' && !Number.isNaN(product.precio) ? product.precio : ''
  );
  const [costo, setCosto] = useState<number | ''>(
    typeof product?.costo === 'number' && !Number.isNaN(product.costo) ? product.costo : 55
  );
  const [estadoComercial, setEstadoComercial] = useState<'nuevo' | 'disponible' | 'preventa' | 'oferta' | 'agotado'>(
    product?.estadoComercial || 'nuevo'
  );

  const [descripcion, setDescripcion] = useState<string>(
    product?.descripcion || ''
  );
  const [imagenes, setImagenes] = useState<string[]>(
    product?.imagenes && product.imagenes.length > 0
      ? product.imagenes
      : product?.imagen
      ? [product.imagen]
      : []
  );
  const [inputUrl, setInputUrl] = useState<string>('');
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [publicado, setPublicado] = useState<boolean>(product ? product.publicado : true);
  const [destacado, setDestacado] = useState<boolean>(product ? product.destacado : false);
  const [stock, setStock] = useState<StockBySize>(() => {
    if (product?.stock && Object.keys(product.stock).length > 0) {
      return product.stock;
    }
    if (product?.tallas && product.tallas.length > 0) {
      const initStock: StockBySize = {};
      product.tallas.forEach((t) => {
        initStock[t.toUpperCase()] = 0;
      });
      return initStock;
    }
    return { S: 0, M: 0, L: 0, XL: 0 };
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Estados del selector modal de Mediateca Cloudinary
  interface ColeccionOpcion {
    id: string;
    nombre: string;
    slug: string;
    totalProductos?: number;
  }
  const [coleccionesDisponibles, setColeccionesDisponibles] = useState<ColeccionOpcion[]>([]);
  const [isLoadingCols, setIsLoadingCols] = useState<boolean>(false);

  const cargarColecciones = async () => {
    setIsLoadingCols(true);
    try {
      const res = await fetch('/api/admin/colecciones');
      const data = await res.json().catch(() => ({}));
      if (data.success && Array.isArray(data.colecciones)) {
        setColeccionesDisponibles(data.colecciones);
      } else {
        const { data: dbCols } = await supabase
          .from('coleccion')
          .select('id, nombre, slug')
          .order('orden', { ascending: true })
          .order('nombre', { ascending: true });
        if (dbCols) {
          setColeccionesDisponibles(dbCols.map((c: any) => ({ ...c, totalProductos: 0 })));
        }
      }
    } catch (e) {
      console.warn('Error al cargar colecciones:', e);
    } finally {
      setIsLoadingCols(false);
    }
  };

  useEffect(() => {
    cargarColecciones();
  }, []);

  const normalizarTexto = (texto: string) => {
    return texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  };

  const handleCrearColeccion = async () => {
    const nombreLimpio = seccionNueva.trim();
    if (!nombreLimpio) {
      toast.error('El nombre de la nueva colección no puede estar vacío');
      return;
    }

    const normNombre = normalizarTexto(nombreLimpio);
    const colExistente = coleccionesDisponibles.find(
      (c) => normalizarTexto(c.nombre) === normNombre || normalizarTexto(c.slug) === normNombre
    );

    if (colExistente) {
      toast.info(`La colección "${colExistente.nombre}" ya existe. Seleccionada automáticamente.`);
      setColeccion(colExistente.nombre);
      setSeccionNueva('');
      return;
    }

    const toastCreando = toast.loading('Creando nueva colección...');
    try {
      const baseSlug = normNombre.replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const finalSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;

      const { data: newCol, error } = await supabase
        .from('coleccion')
        .insert({
          nombre: nombreLimpio,
          slug: finalSlug,
          activa: true,
          orden: coleccionesDisponibles.length + 1,
        })
        .select('id, nombre, slug')
        .single();

      if (error || !newCol) {
        throw error || new Error('No se pudo crear la colección');
      }

      toast.dismiss(toastCreando);
      toast.success(`Colección "${newCol.nombre}" creada y seleccionada`);

      const nuevaOpcion: ColeccionOpcion = {
        id: newCol.id,
        nombre: newCol.nombre,
        slug: newCol.slug,
        totalProductos: 0,
      };

      setColeccionesDisponibles((prev) => [...prev, nuevaOpcion]);
      setColeccion(newCol.nombre);
      setSeccionNueva('');
      window.dispatchEvent(new CustomEvent('inventory-changed'));
    } catch (err: any) {
      toast.dismiss(toastCreando);
      toast.error('Error al crear colección: ' + (err?.message || 'Error desconocido'));
    }
  };

  const [showMediaLibrary, setShowMediaLibrary] = useState<boolean>(false);
  const [isLoadingMedia, setIsLoadingMedia] = useState<boolean>(false);
  const [mediaImages, setMediaImages] = useState<string[]>([]);

  useEffect(() => {
    // Reiniciar estados de mediateca al alternar producto
    setShowMediaLibrary(false);
    setIsLoadingMedia(false);
    setMediaImages([]);
    setInputUrl('');

    if (product) {
      setSku(product.sku);
      setNombre(product.nombre);
      setColeccion(product.coleccion || product.seccion || '');
      setTipo(product.tipo || 'Polera');
      setPrecio(typeof product.precio === 'number' && !Number.isNaN(product.precio) ? product.precio : '');
      setCosto(typeof product.costo === 'number' && !Number.isNaN(product.costo) ? product.costo : 55);
      setEstadoComercial(product.estadoComercial || 'disponible');
      setDescripcion(product.descripcion || '');
      setImagenes(
        product.imagenes && product.imagenes.length > 0
          ? product.imagenes
          : product.imagen
          ? [product.imagen]
          : []
      );
      setPublicado(product.publicado);
      setDestacado(product.destacado);
      if (product.stock && Object.keys(product.stock).length > 0) {
        setStock(product.stock);
      } else if (product.tallas && product.tallas.length > 0) {
        const s: StockBySize = {};
        product.tallas.forEach((t) => { s[t.toUpperCase()] = 0; });
        setStock(s);
      } else {
        setStock({ S: 0, M: 0, L: 0, XL: 0 });
      }
    } else {
      setSku(`ZRN-${Date.now().toString(36).slice(-4).toUpperCase()}`);
      setNombre('');
      setColeccion('');
      setTipo('Polera');
      setPrecio('');
      setCosto(55);
      setEstadoComercial('nuevo');
      setDescripcion('');
      setImagenes([]);
      setStock({ S: 0, M: 0, L: 0, XL: 0 });
    }
  }, [product]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (imagenes.length + files.length > 5) {
      toast.error('Máximo 5 imágenes por producto');
      return;
    }

    setIsUploading(true);
    const toastId = toast.loading('Convirtiendo a WebP y subiendo a Cloudinary...');

    try {
      let uploadedCount = 0;
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const res = await uploadImageToCloudinary(file, 'zairen/productos');
        if (res.success && res.url) {
          setImagenes((prev) => [...prev, res.url]);
          uploadedCount++;
        } else {
          toast.error(res.error || `Error al procesar ${file.name}`, { id: toastId, duration: 9000 });
          return;
        }
      }
      if (uploadedCount > 0) {
        toast.success(
          uploadedCount === 1
            ? 'Imagen convertida a .webp y guardada en Cloudinary'
            : `${uploadedCount} imágenes convertidas a .webp y guardadas`,
          { id: toastId }
        );
      }
    } catch (err: any) {
      toast.error('Error al procesar/subir imagen: ' + (err?.message || 'Error desconocido'), { id: toastId });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const openMediaLibrary = () => {
    setShowMediaLibrary(true);
  };


  const handleAddUrl = () => {
    if (!inputUrl.trim()) return;
    if (imagenes.length >= 5) {
      toast.error('Límite de 5 imágenes alcanzado');
      return;
    }
    setImagenes((prev) => [...prev, inputUrl.trim()]);
    setInputUrl('');
    toast.info('Imagen añadida desde URL');
  };

  const handleRemoveImage = (index: number) => {
    setImagenes((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSetPrimary = (index: number) => {
    setImagenes((prev) => {
      const selected = prev[index];
      const rest = prev.filter((_, i) => i !== index);
      return [selected, ...rest];
    });
    toast.success('Imagen principal reasignada');
  };

  const handleDeleteProduct = async () => {
    if (!product) return;
    if (!confirm(`¿Estás seguro de retirar o eliminar "${nombre}" del catálogo?`)) return;

    const toastLoading = toast.loading('Procesando eliminación...');
    try {
      const res = await fetch('/api/admin/productos', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: product.id }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        toast.dismiss(toastLoading);
        if (data.error === 'REQUIERE_ARCHIVO') {
          const deseaArchivar = confirm(
            `La prenda "${nombre}" tiene ${data.pedidosAsociados} pedido(s) asociados en el historial contable.\n\nPara proteger la trazabilidad de ventas, NO puede borrarse físicamente. ¿Deseas ARCHIVARLA (desactivarla para que no aparezca en la tienda pública)?`
          );
          if (deseaArchivar) {
            const archToast = toast.loading('Archivando prenda...');
            const archRes = await fetch('/api/admin/productos', {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: product.id, forzarArchivo: true }),
            });
            const archData = await archRes.json().catch(() => ({}));
            toast.dismiss(archToast);
            if (archRes.ok && archData.success) {
              toast.success(archData.message || 'Prenda archivada exitosamente.');
              onClose();
              window.dispatchEvent(new CustomEvent('inventory-changed'));
            } else {
              toast.error(archData.error || 'No se pudo archivar la prenda.');
            }
          }
          return;
        } else {
          toast.error(data.error || 'Error al procesar la eliminación.');
          return;
        }
      }

      toast.dismiss(toastLoading);
      toast.success(data.message || 'Prenda eliminada definitivamente.');
      onClose();
      window.dispatchEvent(new CustomEvent('inventory-changed'));
    } catch (err: any) {
      toast.dismiss(toastLoading);
      toast.error('Error al procesar: ' + (err?.message || 'Error de conexión'));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) {
      toast.error('El nombre de la prenda es obligatorio');
      return;
    }

    const toastLoading = toast.loading('Guardando prenda en la base de datos...');

    try {
      const tallasArray = Object.keys(stock).length > 0
        ? Object.keys(stock).map((t) => t.trim().toUpperCase())
        : ['S', 'M', 'L', 'XL'];

      const coleccionFinal = seccionNueva.trim() !== '' ? seccionNueva.trim() : coleccion;
      const tipoFinal = tipoNuevo.trim() !== '' ? tipoNuevo.trim() : tipo;

      // 1. Asegurar o crear la colección en Supabase
      let coleccionId: string | null = null;
      try {
        const { data: existingCol } = await supabase
          .from('coleccion')
          .select('id')
          .ilike('nombre', coleccionFinal)
          .maybeSingle();

        if (existingCol) {
          coleccionId = existingCol.id;
        } else {
          const colSlug = coleccionFinal.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
          const { data: newCol, error: colErr } = await supabase
            .from('coleccion')
            .insert({
              nombre: coleccionFinal,
              slug: `${colSlug}-${Date.now().toString().slice(-4)}`,
              activa: true,
            })
            .select('id')
            .single();

          if (!colErr && newCol) {
            coleccionId = newCol.id;
          }
        }
      } catch (colErr) {
        console.warn('Coleccion error:', colErr);
      }

      if (!coleccionId) {
        const { data: firstCol } = await supabase.from('coleccion').select('id').limit(1).maybeSingle();
        if (firstCol) coleccionId = firstCol.id;
      }

      // 2. Insertar o actualizar producto
      const baseSlug = product?.slug || nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const finalSlug = product ? baseSlug : `${baseSlug}-${Date.now().toString().slice(-4)}`;

      const precioNum = typeof precio === 'number' && !Number.isNaN(precio) ? precio : (parseFloat(String(precio)) || 0);
      const costoNum = typeof costo === 'number' && !Number.isNaN(costo) ? costo : (parseFloat(String(costo)) || 0);

      const productPayload: any = {
        nombre,
        slug: finalSlug,
        descripcion,
        precio_venta: precioNum,
        stock_minimo: 4,
        activo: true,
        publicado,
        destacado,
        estado_comercial: ['preventa', 'promocion', 'oferta', 'nuevo'].includes(estadoComercial) ? estadoComercial : 'ninguno',
      };
      if (coleccionId) {
        productPayload.coleccion_id = coleccionId;
      }

      let savedProductId = product?.id;
      const isUUID = product?.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(product.id);

      if (isUUID && savedProductId) {
        const { error: updErr } = await supabase.from('producto').update(productPayload).eq('id', savedProductId);
        if (updErr) throw updErr;
      } else {
        const { data: newP, error: insErr } = await supabase.from('producto').insert(productPayload).select('id').single();
        if (insErr) throw insErr;
        savedProductId = newP.id;
      }

      // 3. Guardar Imágenes en public.imagen
      if (savedProductId) {
        try {
          await supabase.from('imagen').delete().eq('producto_id', savedProductId);
          const validImgs = imagenes.filter(Boolean);
          if (validImgs.length > 0) {
            const imgRows = validImgs.map((url, idx) => ({
              producto_id: savedProductId,
              url_imagen: url,
              es_portada: idx === 0,
              orden: idx,
              tipo: idx === 0 ? 'frontal' : idx === 1 ? 'dorsal' : 'galeria',
            }));
            await supabase.from('imagen').insert(imgRows);
          }
        } catch (imgErr) {
          console.warn('Imagen error:', imgErr);
        }

        // 4. Guardar Tallas como atributos
        try {
          await supabase.from('atributo_producto').delete().eq('producto_id', savedProductId).eq('clave', 'talla');
          
          // Guardar como 'talla' unicamente aquellas variantes con stock positivo real
          const tallasConStockReal = Object.entries(stock)
            .filter(([_, qty]) => Number(qty) > 0)
            .map(([talla]) => talla.toUpperCase());

          const finalTallasToSave = tallasConStockReal.length > 0
            ? Array.from(new Set(tallasConStockReal))
            : tallasArray;

          if (finalTallasToSave.length > 0) {
            const attrRows = finalTallasToSave.map((talla, idx) => ({
              producto_id: savedProductId,
              clave: 'talla',
              valor: talla,
              orden: idx,
            }));
            await supabase.from('atributo_producto').insert(attrRows);
          }

          // Guardar stock específico de cada talla para eliminar el bug de XL
          await supabase.from('atributo_producto').delete().eq('producto_id', savedProductId).ilike('clave', 'stock_%');
          const stockRows = Object.entries(stock).map(([talla, qty], idx) => ({
            producto_id: savedProductId,
            clave: `stock_${talla.toUpperCase()}`,
            valor: String(Number(qty) || 0),
            orden: idx,
          }));
          if (stockRows.length > 0) {
            await supabase.from('atributo_producto').insert(stockRows);
          }
        } catch (attrErr) {
          console.warn('Atributo error:', attrErr);
        }

        // 5. Guardar inventario
        try {
          const totalStock = Object.values(stock).reduce((a, b) => a + Number(b || 0), 0);
          const { data: centralUbic } = await supabase.from('ubicacion').select('id').eq('nombre', 'CENTRAL').maybeSingle();
          if (centralUbic) {
            await supabase.from('inventario').upsert({
              producto_id: savedProductId,
              ubicacion_id: centralUbic.id,
              cantidad: totalStock,
              cantidad_reservada: 0,
            }, { onConflict: 'producto_id,ubicacion_id' });
          }
        } catch (invErr) {
          console.warn('Inventario error:', invErr);
        }
      }

      toast.dismiss(toastLoading);

      const updatedItem: InventarioItem = {
        id: savedProductId || `prod-${Date.now()}`,
        sku,
        nombre,
        slug: finalSlug,
        coleccion: coleccionFinal,
        seccion: coleccionFinal,
        tipo: tipoFinal,
        precio: precioNum,
        costo: costoNum,
        stock,
        estadoComercial,
        tallas: tallasArray.length > 0 ? tallasArray : ['S', 'M', 'L', 'XL'],
        descripcion,
        imagen: imagenes[0] || 'https://res.cloudinary.com/ds4qnoypm/image/upload/v1791690155/zairen_logo_oficial_nehjev.webp',
        imagenDorsal: imagenes[1] || undefined,
        imagenes,
        publicado,
        destacado,
      };

      onSave(updatedItem);
      fetch('/api/admin/revalidar-catalogo', { method: 'POST' })
        .then(() => toast.info('Catálogo actualizado'))
        .catch(() => {});
      toast.success(product ? 'Prenda actualizada con éxito' : 'Nueva prenda registrada en inventario', {
        description: `Colección: ${coleccionFinal} • Stock total: ${Object.values(stock).reduce((a, b) => a + Number(b || 0), 0)} uds`,
      });
      window.dispatchEvent(new CustomEvent('inventory-changed'));
    } catch (err: any) {
      toast.dismiss(toastLoading);
      toast.error('Error al guardar en Supabase: ' + (err?.message || 'Verifica la conexión'));
    }
  };

  return (
    <div className="bg-store-raised rounded-none relative flex flex-col h-full sm:h-auto sm:max-h-[92vh] w-full max-w-full overflow-hidden shadow-2xl border border-store-border">
      {/* Indicador carmesí superior */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-store-action via-store-action-hover to-store-action z-20"></div>

      {/* Header del Formulario (Fijo) */}
      <div className="shrink-0 px-4 sm:px-6 pt-4 pb-3 border-b border-white/[0.08] flex items-center justify-between bg-store-raised z-10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-none bg-store-action/20 flex items-center justify-center text-store-accent">
            <span className="material-symbols-outlined text-[18px]">edit_document</span>
          </div>
          <div>
            <span className="font-mono text-[10px] text-store-accent uppercase tracking-widest block leading-none">
              {product ? 'MODAL DE EDICIÓN // ZAIREN CORE' : 'NUEVO REGISTRO // ZAIREN CORE'}
            </span>
            <h2 className="font-headline text-lg font-bold text-store-text uppercase mt-0.5">
              {nombre || 'NUEVA PRENDA'} <span className="text-store-accent font-mono text-xs">// {sku}</span>
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-none bg-store-panel font-mono text-[11px] text-store-accent">
            {product ? `ID: ${product.id}` : 'NUEVO REGISTRO'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-none bg-store-panel hover:bg-store-action text-store-text hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            title="Cerrar modal"
          >
            ✕
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {/* Cuerpo desplazable independiente con overscroll-contain */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* ======================================================== */}
          {/* COLUMNA IZQUIERDA: Nombre, Fotos y Descripción (7 cols) */}
          {/* ======================================================== */}
          <div className="md:col-span-7 space-y-5">
            {/* 1. Nombre del Producto */}
            <div>
              <label className="font-mono text-xs text-store-muted uppercase tracking-wider block mb-1">
                Nombre del Producto *
              </label>
              <input
                type="text"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej: Samurai Mecha Kanji // Oversized Tee"
                className="w-full bg-store-panel text-white font-sans text-xs px-3.5 py-2.5 rounded-none border border-white/[0.08] focus:border-store-edge focus:outline-none"
                required
              />
            </div>

            {/* 2. Galería de Fotos */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-mono text-xs text-store-muted uppercase tracking-wider">
                  Fotos de la Prenda ({imagenes.length}/5)
                </label>
                <span className="font-mono text-[10px] text-store-accent">
                  ★ La 1ra es frontal, 2da dorsal
                </span>
              </div>

              {/* Botones Subir Cloudinary + Mediateca Existente */}
              <div className="flex gap-2">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  multiple
                  accept="image/*"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading || imagenes.length >= 5}
                  className="flex-1 py-2.5 px-4 bg-store-panel hover:bg-store-panel border border-white/[0.08] text-white font-mono text-xs uppercase rounded-none flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[16px] text-store-accent">
                    cloud_upload
                  </span>
                  <span>{isUploading ? 'Convirtiendo WebP...' : 'Subir Fotos (.webp)'}</span>
                </button>

                <button
                  type="button"
                  onClick={openMediaLibrary}
                  disabled={imagenes.length >= 5}
                  className="py-2.5 px-3.5 bg-store-raised hover:bg-store-panel border border-store-edge/40 hover:border-store-edge text-store-accent hover:text-white font-mono text-xs uppercase rounded-none flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  title="Reutilizar fotos existentes de Cloudinary"
                >
                  <span className="material-symbols-outlined text-[16px] text-store-accent">
                    photo_library
                  </span>
                  <span>Mediateca</span>
                </button>
              </div>

              {/* Input URL Alternativo */}
              <div className="flex gap-2">
                <input
                  type="url"
                  value={inputUrl}
                  onChange={(e) => setInputUrl(e.target.value)}
                  placeholder="O ingresa URL externa..."
                  className="flex-1 bg-store-panel text-white font-mono text-xs px-3 py-2 rounded-none border border-white/[0.08] focus:border-store-edge focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddUrl}
                  className="px-4 bg-store-panel hover:bg-store-panel text-store-text text-xs font-mono rounded-none border border-white/[0.08] cursor-pointer"
                >
                  + Añadir
                </button>
              </div>

              {/* Grilla Miniaturas */}
              <div className="grid grid-cols-5 gap-2 pt-1">
                {imagenes.map((img, idx) => (
                  <div
                    key={`${img}-${idx}`}
                    className="relative aspect-[3/4] bg-store-surface border border-white/[0.1] rounded-none overflow-hidden group"
                  >
                    <img src={img} alt="" className="w-full h-full object-cover" />
                    {idx === 0 && (
                      <span className="absolute top-1 left-1 bg-store-action text-white text-[9px] font-mono px-1 py-0.5 rounded-none font-bold">
                        PORTADA
                      </span>
                    )}
                    {idx === 1 && (
                      <span className="absolute top-1 left-1 bg-store-action text-white text-[9px] font-mono px-1 py-0.5 rounded-none font-bold">
                        DORSAL
                      </span>
                    )}
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center gap-1 transition-opacity">
                      {idx !== 0 && (
                        <button
                          type="button"
                          onClick={() => handleSetPrimary(idx)}
                          title="Hacer portada"
                          className="w-6 h-6 rounded-none bg-white/20 hover:bg-store-action text-white text-xs flex items-center justify-center cursor-pointer"
                        >
                          ★
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(idx)}
                        title="Eliminar foto"
                        className="w-6 h-6 rounded-none bg-store-action/80 hover:bg-store-action text-white text-xs flex items-center justify-center cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 3. Descripción Conceptual de la Prenda */}
            <div>
              <label className="font-mono text-xs text-store-muted uppercase tracking-wider block mb-1">
                Descripción Conceptual
              </label>
              <textarea
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                rows={3}
                placeholder="Describe el corte, estética y detalles de la prenda..."
                className="w-full bg-store-panel text-store-text font-sans text-xs px-3.5 py-2.5 rounded-none border border-white/[0.08] focus:border-store-edge focus:outline-none resize-none leading-relaxed"
              />
            </div>
          </div>

          {/* ======================================================== */}
          {/* COLUMNA DERECHA: Colección, Precios, Stock y Estado (5 cols) */}
          {/* ======================================================== */}
          <div className="md:col-span-5 space-y-4">
            {/* 4. Colección / Drop y Tipo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-mono text-xs text-store-muted uppercase tracking-wider block">
                    Colección // Drop
                  </label>
                  <a
                    href="/admin/colecciones"
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-[9px] text-store-accent hover:underline uppercase font-bold"
                  >
                    Drops ↗
                  </a>
                </div>
                <select
                  value={coleccion}
                  onChange={(e) => setColeccion(e.target.value)}
                  className="w-full bg-store-panel text-white font-mono text-xs px-3.5 py-2.5 rounded-none border border-white/[0.08] focus:border-store-edge focus:outline-none"
                >
                  <option value="">-- Seleccionar --</option>
                  {coleccionesDisponibles.map((col) => (
                    <option key={col.id} value={col.nombre}>
                      {col.nombre}
                    </option>
                  ))}
                  <option value="__nueva__">+ Crear nuevo drop...</option>
                </select>
                {coleccion === '__nueva__' && (
                  <div className="flex items-center gap-2 mt-1.5">
                    <input
                      type="text"
                      value={seccionNueva}
                      onChange={(e) => setSeccionNueva(e.target.value)}
                      placeholder="Nombre..."
                      className="flex-1 bg-store-panel text-white font-mono text-xs px-2.5 py-1.5 rounded-none border border-store-edge focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleCrearColeccion}
                      className="px-2.5 py-1.5 bg-store-action hover:bg-store-action-hover text-white font-mono text-xs uppercase font-bold cursor-pointer"
                    >
                      OK
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="font-mono text-xs text-store-muted uppercase tracking-wider block mb-1">
                  Categoría
                </label>
                <select
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value)}
                  className="w-full bg-store-panel text-white font-mono text-xs px-3.5 py-2.5 rounded-none border border-white/[0.08] focus:border-store-edge focus:outline-none"
                >
                  <option value="Polera">Polera</option>
                  <option value="Hoodie">Hoodie</option>
                  <option value="Pantalón">Pantalón</option>
                  <option value="Accesorio">Accesorio</option>
                  <option value="Gorra">Gorra</option>
                  <option value="__nuevo__">+ Otro tipo...</option>
                </select>
                {tipo === '__nuevo__' && (
                  <input
                    type="text"
                    value={tipoNuevo}
                    onChange={(e) => setTipoNuevo(e.target.value)}
                    placeholder="Escribe el tipo..."
                    className="w-full bg-store-panel text-white font-mono text-xs px-2.5 py-1.5 rounded-none border border-store-edge mt-1.5 focus:outline-none"
                  />
                )}
              </div>
            </div>

            {/* 5. Precios, Costo & SKU */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="font-mono text-xs text-store-muted uppercase tracking-wider block mb-1">
                  Precio (Bs) *
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={precio === '' || Number.isNaN(precio) ? '' : precio}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '') {
                      setPrecio('');
                    } else {
                      const num = parseFloat(val);
                      setPrecio(Number.isNaN(num) ? '' : num);
                    }
                  }}
                  placeholder="Ej: 180"
                  className="w-full bg-store-panel text-white font-price font-bold text-sm px-3 py-2 rounded-none border border-white/[0.08] focus:border-store-edge focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="font-mono text-xs text-store-muted uppercase tracking-wider block mb-1">
                  Costo (Bs)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={costo === '' || Number.isNaN(costo) ? '' : costo}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '') {
                      setCosto('');
                    } else {
                      const num = parseFloat(val);
                      setCosto(Number.isNaN(num) ? '' : num);
                    }
                  }}
                  className="w-full bg-store-panel text-store-muted font-price text-sm px-3 py-2 rounded-none border border-white/[0.08] focus:border-store-edge focus:outline-none"
                />
              </div>

              <div>
                <label className="font-mono text-xs text-store-muted uppercase tracking-wider block mb-1">
                  SKU (Auto)
                </label>
                <input
                  type="text"
                  value={sku}
                  readOnly
                  className="w-full bg-store-raised text-store-accent font-mono font-bold text-xs px-3 py-2.5 rounded-none border border-white/[0.08] cursor-not-allowed uppercase select-all"
                  title="Identificador generado automáticamente por el sistema"
                />
              </div>
            </div>

            {/* 6. Matriz de Stock x Talla */}
            <div>
              <MatrizStock stock={stock} onChange={setStock} />
            </div>

            {/* 7. Estado Comercial & Visibilidad */}
            <div className="space-y-3 pt-1">
              <div>
                <label className="font-mono text-xs text-store-muted uppercase tracking-wider block mb-1">
                  Estado Comercial
                </label>
                <select
                  value={estadoComercial}
                  onChange={(e) => setEstadoComercial(e.target.value as any)}
                  className="w-full bg-store-panel text-store-text font-mono text-xs px-3.5 py-2.5 rounded-none border border-white/[0.08] focus:border-store-edge focus:outline-none"
                >
                  <option value="nuevo">NUEVO (Verde)</option>
                  <option value="disponible">DISPONIBLE (Azul)</option>
                  <option value="preventa">PREVENTA (Morado)</option>
                  <option value="oferta">OFERTA (Ámbar)</option>
                  <option value="agotado">AGOTADO (Rojo)</option>
                </select>
              </div>

              {/* Visibilidad y Destacado */}
              <div className="flex items-center gap-6 pt-1">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={publicado}
                    onChange={(e) => setPublicado(e.target.checked)}
                    className="w-4 h-4 rounded-none bg-store-panel border-white/20 text-store-accent focus:ring-store-edge focus:ring-offset-0 cursor-pointer accent-store-action"
                  />
                  <span className="font-mono text-xs text-store-text uppercase">
                    Publicado en Tienda
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={destacado}
                    onChange={(e) => setDestacado(e.target.checked)}
                    className="w-4 h-4 rounded-none bg-store-panel border-white/20 text-store-accent focus:ring-store-edge focus:ring-offset-0 cursor-pointer accent-store-action"
                  />
                  <span className="font-mono text-xs text-store-text uppercase">
                    Destacado (Home)
                  </span>
                </label>
              </div>
            </div>
          </div>
        </div>
        </div>

        {/* Footer con Acciones Fijo en Base */}
        <div className="shrink-0 bg-store-raised/95 backdrop-blur-md px-4 sm:px-6 py-3 border-t border-white/[0.08] flex items-center justify-between z-10">
          <div className="flex items-center gap-2 text-xs font-mono text-store-muted">
            <span className="w-2 h-2 rounded-none bg-store-action"></span>
            <span>SKU: {sku}</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 sm:px-5 py-2 sm:py-2.5 rounded-none bg-store-panel hover:bg-store-panel text-store-muted hover:text-white font-mono text-xs uppercase tracking-wider transition-colors cursor-pointer border border-white/[0.08]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 sm:px-6 py-2 sm:py-2.5 rounded-none bg-store-action hover:bg-store-action-hover text-white font-mono text-xs uppercase tracking-wider font-bold transition-all shadow-lg hover:shadow-store-action/20 cursor-pointer border border-store-edge"
            >
              {product ? 'Guardar Cambios' : 'Registrar Prenda'}
            </button>
          </div>
        </div>
      </form>

      {/* Modal Selector de Mediateca Cloudinary */}
      <MediaLibraryModal
        isOpen={showMediaLibrary}
        onClose={() => setShowMediaLibrary(false)}
        alreadySelectedUrls={imagenes}
        onSelectImages={(selectedUrls) => {
          setImagenes((prev) => {
            const combined = [...prev, ...selectedUrls];
            return combined.slice(0, 5);
          });
        }}
        maxSelection={5}
      />
    </div>
  );
}
