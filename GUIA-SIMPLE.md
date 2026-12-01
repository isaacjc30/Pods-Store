# Guía simple de Pods Store MX

## Cambiar productos y ofertas

- En `js/config.js` puedes cambiar nombres, precios, descripciones y fotos. Las fotos se guardan en `img/products/`; escribe el nombre del archivo en la lista del producto.
- Las Ofertas se generan solas. Un producto aparece cuando `referenceVerified` dice `true` y `referencePrice` es mayor que `price`. Si sus existencias son cero, no aparece en Ofertas.
- Para cambiar existencias, abre el panel de administración y entra en **Productos**. Escribe las piezas disponibles y guarda.

## Banner y contador

- El texto y el contador están en `js/holiday-banner.js`. El contador usa la hora de Ciudad de México.
- Con Supabase activo, puedes apagar el modo desde **Panel → Ajustes → Modo navideño**. Sin backend, el modo queda encendido por defecto y no hay un interruptor en el panel.

## Panel de administración

- **Resumen:** ventas, pedidos, ticket promedio, productos vendidos y clics a WhatsApp.
- **Pedidos:** buscar compras y actualizar su estado y garantía.
- **Productos:** cambiar precio, existencias y descripción.
- **Paquetes:** crear combos con precio final.
- **Cotizaciones:** atender solicitudes de mayoreo y cambiar su estado.
- **Cupones:** crear descuentos con fechas y límite de usos.
- **Ajustes:** configurar el anuncio superior y el modo navideño.
- **Reseñas:** aprobar o rechazar antes de publicar.
- **Chats:** responder conversaciones y guardar respuestas rápidas.

## Cuida estos archivos y fotos

- No borres imágenes de `img/products/`, `img/reviews/` ni `img/products/ProductsPodsStoreMX/`.
- No cambies `CONFIG.wholesale.enabled` si no quieres mostrar u ocultar la sección de mayoreo.
- No edites `js/backend.js` ni los archivos de `backend/migrations/` para cambiar productos o textos. Para esos datos usa `js/config.js` o el panel.

## Subir cambios a Netlify

- Si publicas a mano, sube la carpeta principal completa, la que contiene `index.html`, CSS, JavaScript e imágenes. No subas solo `index.html`.
- Si el sitio se publica desde un repositorio conectado, guarda los cambios en esa carpeta y usa el método de publicación que ya tiene configurado el sitio.
- Al terminar, abre la dirección de la tienda y revisa que cargue la página y sus fotos.
