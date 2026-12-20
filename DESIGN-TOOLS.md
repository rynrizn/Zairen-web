# Herramientas de diseño y revisión

Esta guía acompaña el rediseño de Zairen Lab y permite repetir sus revisiones desde otros agentes. La portada editorial vive en `/`, el catálogo en `/catalogo` y el formulario en `/contacto`. Las reglas de marca vienen del paquete web y de ZARY de Zairen Lab.

| Herramienta | Referencia y ámbito | Uso |
| --- | --- | --- |
| Modern Web Guidance | [Google Chrome](https://github.com/GoogleChrome/modern-web-guidance), CLI 1.0.5. Instalada en `.agents/skills/modern-web-guidance` del proyecto. | Consultar compatibilidad, movimiento reducido, foco y controles nativos. |
| Impeccable | [Impeccable](https://github.com/pbakaus/impeccable), skill 4.5.1 del proyecto. | Revisar composición, jerarquía, espaciado y contraste de la portada. |
| Unslop | [Unslop](https://github.com/heydamir/unslop). | Primera revisión visual de la entrega. |
| Unslop Anything | [Unslop Anything](https://github.com/erkamyaman/unslop-anything). | Segunda revisión visual y de experiencia. |
| Cloudflare Security Audit Skill | [Cloudflare](https://github.com/cloudflare/security-audit-skill). | Revisión defensiva final de código y configuración. |

Desde la raíz del proyecto, la instalación de la guía de plataforma se puede repetir con `npx modern-web-guidance@1.0.5 install --telemetry=false`. Para otros agentes, el directorio `.agents/skills` o el método de instalación descrito por cada proyecto ofrece las mismas referencias. Las herramientas de revisión son independientes de la compilación y del JavaScript que recibe el visitante.

## Comprobación local

Ejecutar `pnpm check`, `pnpm test` y `pnpm build`. La vista previa del catálogo puede usar la API pública de Supabase configurada o los datos del piloto. No se requieren credenciales administrativas para desarrollar la interfaz.

## Piloto de catálogo

Los dos enlaces WebP de Logo F4 respondieron con el formato RIFF/WEBP y canal alfa. En desarrollo o en una vista previa del rediseño, el catálogo presenta el diseño con selector blanco/negro. Para vincularlo a fichas reales, configura `PUBLIC_PILOT_WHITE_SLUG` y `PUBLIC_PILOT_BLACK_SLUG` con los slugs de los dos productos ya publicados en el entorno de prueba. Cada ficha conserva su registro, su precio, sus tallas, su stock y su galería.

## Portada editorial en React

El HTML de Orvante aporta la escena inicial en capas y las pausas entre tramos. El TXT de componentes aporta los comportamientos. La portada adapta Shuffle y Text Type en el titular y la frase editorial, Infinite Spiral en el acceso a secciones, FAQ de Rare UI en ayuda y el indicador de Gooey Nav en la navegación compartida. Las adaptaciones usan React, HTML nativo y CSS, con pausa, teclado y movimiento reducido.
