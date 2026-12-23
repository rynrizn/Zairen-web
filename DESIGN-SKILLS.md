# Herramientas de diseño de Zairen Lab

Desde la raíz del repositorio, con Node, pnpm, curl y tar disponibles, ejecuta estos comandos para preparar una copia nueva.

```sh
node scripts/design-skills.mjs
pnpm dlx impeccable@4.5.1 install --scope=project
```

El primer comando instala tres guías en `.agents/skills/` con sus referencias, scripts y licencias. Las revisiones completas están fijadas en [el instalador](scripts/design-skills.mjs). Conserva las instalaciones previas y comprueba sus manifiestos. El segundo comando permite elegir el agente para Impeccable. En este proyecto ya se usaba la versión 4.5.1 de Impeccable con el motor 0.1.12.

Los agentes que admitan skills locales pueden abrir cada `SKILL.md` directamente. Para otros entornos, consulta las guías y los comandos desde la raíz. Las carpetas locales de agentes se excluyen de Git. Este registro y el instalador forman parte del repositorio.

| Herramienta | Versión o revisión de partida | Ruta de la guía | Uso |
| --- | --- | --- | --- |
| [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance) | f86bda73 · CLI 1.0.5 | `.agents/skills/modern-web-guidance/SKILL.md` | Fases 1 y 2 · carga de la fotografía, estabilidad visual y reducción de movimiento |
| [Impeccable](https://github.com/pbakaus/impeccable) | 4.5.1 | `.agents/skills/impeccable/SKILL.md` | Fases 1 y 2 · jerarquía editorial, espacio y animación del hero |
| [Unslop](https://github.com/heydamir/unslop) | 7b01aa91 | `.agents/skills/unslop/SKILL.md` | Fase 5 · revisión visual de superficies, jerarquía y fotografía |
| [Unslop Anything](https://github.com/erkamyaman/unslop-anything) | 790064ca | `.agents/skills/unslop-anything/SKILL.md` | Fase 5 · revisión de interacción, accesibilidad y estados |

## Consultas reproducibles

```sh
pnpm dlx modern-web-guidance@1.0.5 search "optimize hero image" --telemetry=false
pnpm dlx modern-web-guidance@1.0.5 retrieve optimize-image-priority,motion --telemetry=false
pnpm dlx impeccable@4.5.1 detect src/components/landing
```

Impeccable también admite una URL local con el servidor en marcha. En Windows su lanzador del proyecto es `.agents/skills/impeccable/scripts/impeccable.cmd`. Para revisar las interacciones, usa las capturas de ambos temas junto con la navegación por teclado y la preferencia de movimiento reducido.

## Revisión final

Unslop identificó franjas alrededor de fotografías cuadradas y controles visualmente recargados. Se ajustaron las proporciones de las fichas y se simplificaron los acentos. Unslop Anything revisó navegación, filtros y tallas. Se conservaron los controles y sus rutas, se mejoró el foco y se evitó que Zary tape nombres en el catálogo. La revisión de controles conservó 9 enlaces, 5 campos y 92 manejadores.
