# Backend de Pods Store MX (reseñas, chat, pedidos y catálogo)

La web puede usar Supabase para reseñas, chat, pedidos y catálogo. Para activar esos módulos, crea el proyecto, ejecuta el esquema y las migraciones, y conecta la URL y la clave pública.

## 1. Crear el proyecto
1. Entra a supabase.com, crea una cuenta y un proyecto nuevo (guarda la contraseña de la base de datos).
2. Ve a **SQL Editor > New query**, pega el contenido de `backend/schema.sql` y dale **Run**.
3. Ejecuta, en orden, `backend/migrations/002_orders.sql`, `003_products_events.sql` y después `004_stock.sql` hasta `010_order_tracking.sql`.
   Cada migración posterior agrega inventario, paquetes, cotizaciones, respuestas rápidas, ajustes del sitio, cupones y seguimiento.
   El inventario que añade `004_stock.sql` inicia en cero; captura las existencias reales en el panel antes de aceptar pedidos.

## 2. Facebook para entrar al panel
1. En developers.facebook.com crea una app (tipo *Consumer*) y copia el **App ID** y el **App Secret**.
2. En Facebook Login > Settings agrega como URL de redirección la que te muestra Supabase en
   **Authentication > Providers > Facebook**.
3. En Supabase: **Authentication > Providers > Facebook**, activa el proveedor y pega App ID y App Secret.
4. En **Authentication > URL Configuration** pon tu dominio como *Site URL* y agrega
   `https://TU-DOMINIO/admin.html` en *Redirect URLs*.
5. Publica la app de Facebook (modo *Live*) para que tu inicio de sesión funcione.

## 3. Conectar la web
1. En Supabase: **Project Settings > API**. Copia **Project URL** y la clave **anon public** (nunca la *service_role*).
2. Pégalas en `js/config.js`, dentro de `backend`:
   ```js
   backend: { url: "https://xxxx.supabase.co", anonKey: "eyJ..." },
   ```
3. Sube la carpeta completa al hosting.

## 4. Hacerte administrador
1. Entra a `admin.html` y pulsa **Entrar con Facebook**. Al principio dirá que la cuenta no está autorizada.
2. En Supabase, **Authentication > Users**, copia el UUID de tu usuario.
3. En **SQL Editor** ejecuta (cambia el UUID):
   ```sql
   insert into admins (user_id) values ('TU-UUID-AQUI');
   ```
4. Recarga `admin.html`. Ya puedes aprobar reseñas y responder chats.

## Cómo funciona
- **Reseñas:** el visitante escribe su reseña en la web. Llega como *pendiente* y no se ve. Tú la apruebas
  en `admin.html` y entonces aparece en la página. Las fotos se guardan en Storage (máx. 3 MB, JPG/PNG/WebP).
- **Chat:** cada visitante tiene su propio chat (un identificador guardado en su navegador). Lo que escribe
  llega a `admin.html > Chats`. Tus respuestas aparecen en su chat en unos segundos (revisa cada 5 s).
- Sin backend configurado, la web muestra solo las reseñas fijas y el chat con respuestas automáticas.

## Pedidos, catálogo y eventos
- Los pedidos se guardan mediante `create_order_with_stock` cuando el visitante pulsa **Confirmar por WhatsApp**. La función reserva inventario en una transacción; si faltan existencias o falla el guardado, el sitio muestra el error y no abre WhatsApp. El checkout sigue siendo por WhatsApp; la web no cobra.
- La escritura pública de `orders` pasa por esa función. La lectura y los cambios de estado quedan limitados a `is_admin()`.
- `products` permite lectura pública y escritura solo de administradores. `events` guarda únicamente el tipo de evento, producto y ruta; no guarda datos personales.
- La portada conserva `js/config.js` como catálogo de respaldo si Supabase no está configurado, la tabla no está migrada o no tiene productos.
- En `admin.html > Productos`, pulsa **Copiar productos faltantes desde config.js** para hacer la carga manual inicial. El botón no se ejecuta al abrir el sitio y no sobrescribe los IDs existentes.
- En `admin.html > Paquetes`, crea cada paquete con IDs de productos existentes, precio e imagen opcional. En Supabase solo se agrega al carrito mientras sus componentes tengan existencias; en modo local, limita el paquete si sus productos declaran `stock` en `config.js`.
- `Cotizaciones`, `Respuestas rápidas`, `Ajustes` y `Cupones` requieren las migraciones `006` a `009`. Las plantillas iniciales quedan vacías y el modo navideño se crea activado; no se crea un anuncio ni un cupón inicial.
- Configura `CONFIG.siteUrl` en `js/config.js` con el dominio público para compartir fichas de producto. Mientras diga `REEMPLAZAR`, las etiquetas usan el origen actual.
- `seguimiento.html` requiere `010_order_tracking.sql`; la función pública devuelve únicamente el estado y la fecha de vencimiento de garantía.
- La PWA requiere publicar el sitio por HTTPS. El service worker guarda páginas, CSS y JavaScript, y deja las fotos fuera del caché.

## Función de avisos y protección contra spam
1. Instala/inicia sesión en Supabase CLI y vincula el proyecto con `supabase link --project-ref TU-PROJECT-REF`. Luego, desde la raíz de este proyecto, ejecuta `supabase functions deploy notify`. `supabase/config.toml` apunta a `backend/functions/notify/index.ts` y desactiva la verificación JWT para que los webhooks puedan llamar la función; la función valida por separado las solicitudes del navegador y el secreto de webhook. La función valida las reseñas con `TURNSTILE_SECRET_KEY` y usa la clave `service_role` solo en el entorno de Supabase.
2. Configura los secretos de la función: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Para Turnstile, configura `TURNSTILE_SECRET_KEY` y una clave pública real en `CONFIG.turnstileSiteKey` de `js/config.js`. Mientras la clave pública diga `REEMPLAZAR`, el widget no aparece.
3. Para avisos opcionales, configura `RESEND_API_KEY`, `RESEND_TO_EMAIL` y `RESEND_FROM`, o configura `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID`. Sin un proveedor completo, la función no envía avisos.
4. Para activar los avisos por inserciones, crea webhooks de base de datos para `INSERT` en `reviews` y `chat_messages`, con URL `https://TU-PROYECTO.supabase.co/functions/v1/notify` y encabezado `x-notify-secret` igual a `NOTIFY_WEBHOOK_SECRET` (o `Authorization: Bearer <NOTIFY_WEBHOOK_SECRET>` si eliges el tipo Edge Function). Configura ese secreto también en la función. Los avisos no incluyen el contenido de reseñas o mensajes.
5. El límite de tres reseñas por hora se guarda en `localStorage` del navegador. Turnstile se valida del lado servidor cuando `TURNSTILE_SECRET_KEY` está configurada.

## Seguridad y respaldos
- Activa la verificación en dos pasos en las cuentas de Supabase y Facebook que administran el proyecto.
- Activa y revisa las copias de seguridad de la base de datos desde Supabase.
- Rota las claves de Supabase o del proveedor de avisos si se compartieron fuera de un entorno seguro.
- Nunca pongas la clave `service_role` en `js/config.js`, HTML, CSS, JavaScript público ni en el navegador. Guárdala solo como secreto de la función de Supabase.

## Puntos a revisar
- **Fotos pendientes:** están en un bucket público con nombres aleatorios. Si quieres que solo se vean al aprobar, dímelo.
- **Encabezado `x-chat-id`:** si el chat no guarda mensajes, revisa en la consola del navegador si Supabase
  rechaza el encabezado; es lo primero que conviene probar.
- **Respuestas por WhatsApp:** tus respuestas viven en el panel. Si quieres que también avisen por WhatsApp,
  eso requiere la API de WhatsApp Business.
