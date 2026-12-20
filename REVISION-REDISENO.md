# Revisión final del rediseño

## Diseño y navegación

Impeccable 4.5.1, Unslop (`7b01aa91a3`) y Unslop Anything (`04f98ea61f`) revisaron la portada, el contacto, el piloto, ZARY y la navegación por secciones. Se suavizó la barra de navegación, se usó la imagen de la prenda real y se redujo el movimiento de la espiral fuera de pantalla. Se conservaron la jerarquía editorial, el contraste por tema y la navegación estática para teclado o movimiento reducido. El detector de Unslop Anything se usó como guía de revisión y sus avisos visuales se evaluaron en contexto.

Pruebas en el navegador local: portada a 1440 px y a 390 px, pausa de tarjetas, apertura y Escape de ZARY con devolución del foco, selector blanco/negro, imagen del piloto, página de contacto y redirección anterior de colección. Se verificó la lectura pública del catálogo mediante HTTP 200 y las dos cabeceras WebP con canal alfa.

## Controles de seguridad

Revisión defensiva del cambio basada en el modo de diff de Cloudflare Security Audit Skill (`ff8913ca90`). Se revisaron los puntos de entrada nuevos, el destinatario fijo, la validación del servidor, la cuota compartida en D1 y la idempotencia. Se corrigió además el comportamiento del checkout cuando la verificación humana no está disponible. El precio y la disponibilidad se comprueban en los registros de producto. La consulta web coordina el envío después del pedido y no cotiza ese importe.

La prueba automatizada usa SQLite en memoria para ejercitar las consultas de cuota y un proveedor de correo simulado. Si hay una clave de Turnstile antigua que figuró en el repositorio, configúrala con una clave nueva antes de habilitar el checkout del rediseño. El entorno de despliegue debe proporcionar `CLOUDFLARE_TURNSTILE_SECRET_KEY` para pedidos. La configuración del remitente, Turnstile de contacto, el binding D1 administrado y un envío controlado real quedan descritos en [CONTACTO.md](CONTACTO.md). Las verificaciones del entorno publicado requieren esa configuración.

[Cloudflare Security Audit Skill](https://github.com/cloudflare/security-audit-skill) · [Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
