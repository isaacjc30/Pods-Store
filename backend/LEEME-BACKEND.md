# Backend de Pods Store MX (reseñas y chat)

Usa Supabase (plan gratis). La web ya tiene el código; solo hay que crear el proyecto y pegar dos datos.

## 1. Crear el proyecto
1. Entra a supabase.com, crea una cuenta y un proyecto nuevo (guarda la contraseña de la base de datos).
2. Ve a **SQL Editor > New query**, pega el contenido de `backend/schema.sql` y dale **Run**.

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

## Puntos a revisar
- **Spam:** no hay captcha todavía. Si llegan reseñas basura, agrega Cloudflare Turnstile o hCaptcha.
- **Fotos pendientes:** están en un bucket público con nombres aleatorios. Si quieres que solo se vean al aprobar, dímelo.
- **Encabezado `x-chat-id`:** si el chat no guarda mensajes, revisa en la consola del navegador si Supabase
  rechaza el encabezado; es lo primero que conviene probar.
- **Respuestas por WhatsApp:** tus respuestas viven en el panel. Si quieres que también avisen por WhatsApp,
  eso requiere la API de WhatsApp Business.
