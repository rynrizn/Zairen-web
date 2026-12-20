# Activar el formulario de contacto

`/contacto` ofrece WhatsApp desde el lanzamiento. Al habilitar el formulario, los mensajes llegan a `zairenlab@gmail.com` y el correo del visitante queda como dirección de respuesta.

1. Vincula una base Cloudflare D1 como `CONTACT_DB` y aplica `cloudflare/contacto-schema.sql` en el entorno de destino.
2. Configura un widget Turnstile para el dominio de ese entorno. Define `PUBLIC_CONTACT_TURNSTILE_SITE_KEY` y guarda la clave privada de ese widget en `CONTACT_TURNSTILE_SECRET_KEY`.
3. Verifica el remitente en Resend y configura `CONTACT_FROM_EMAIL` y `CONTACT_RESEND_API_KEY`. Define `CONTACT_RATE_LIMIT_SECRET` como un secreto aleatorio de ese entorno.
4. Activa `CONTACT_EMAIL_ENABLED=true` en vista previa y comprueba un envío a la tienda. Confirma `Reply-To` y el mensaje de confirmación antes de habilitarlo en producción.

El servidor exige el origen de la tienda y la verificación humana, limita tamaños y aplica 4 intentos por IP y 35 globales en una hora móvil. D1 mantiene las cuotas entre instancias. Los reintentos del mismo envío conservan una clave de idempotencia. D1 guarda el identificador, marcas de tiempo, resultado y una huella con clave de la IP. El mensaje se envía como texto al proveedor. Si falta la configuración, la página ofrece WhatsApp.

[Cloudflare D1](https://developers.cloudflare.com/d1/worker-api/d1-database/) · [Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) · [Idempotencia en Resend](https://resend.com/docs/dashboard/emails/idempotency-keys)
