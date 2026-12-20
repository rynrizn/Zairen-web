import { useState, type ComponentProps } from 'react';
import { garmentTone } from '../../lib/garment';

type Props = ComponentProps<'img'> & { src: string; name: string; alt: string };

export function GarmentImage({ name, src, alt, ...props }: Props) {
  const [result, setResult] = useState<{ url: string; state: 'loaded' | 'error' }>();
  const state = src === result?.url ? result.state : 'pending';
  return (
    <img {...props} data-garment={garmentTone(src, name)} data-image={state}
      ref={node => {
        // Una foto SSR puede estar en caché antes de hidratar la isla.
        if (node?.complete && state === 'pending') {
          setResult({ url: src, state: node.naturalWidth ? 'loaded' : 'error' });
        }
      }}
      src={state === 'error' ? '/brand/zairen-isotipo-una-tinta-oscuro.svg' : src}
      srcSet={state === 'error' ? undefined : props.srcSet}
      alt={state === 'error' ? 'Foto no disponible · ' + alt : alt}
      onLoad={() => { if (state === 'pending') setResult({ url: src, state: 'loaded' }); }}
      onError={() => { if (state !== 'error') setResult({ url: src, state: 'error' }); }}
    />
  );
}
