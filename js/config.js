// ===== CONFIGURACIÓN ÚNICA DE POD STORE MX =====
// Todos los datos comerciales se editan aquí. Precios, disponibilidad, mayoreo y ofertas
// se usan en catálogo, ficha, carrito, ofertas y mensajes de WhatsApp.

// ===== FOTOS =====
// Lista de fotos por producto (archivos dentro de img/products/). La primera es la portada.
// Para agregar una foto: copia el archivo a img/products/ y agrégalo aquí. Ver LEEME-FOTOS.md.
const PHOTO_FILES = {
  max: ["max.jpg", "max-2.jpg", "max-3.jpg", "max-4.jpg", "max-5.jpg", "max-6.jpg", "max-7.jpg", "max-8.jpg", "max-9.jpg", "max-10.jpg", "max-11.jpg"],
  "series-11-nike": ["series-11-nike.jpg", "series-11-nike-1.jpg", "series-11-nike-2.jpg"],
  "ultra-3": ["ultra-3.jpg", "ultra-3-1.jpg", "ultra-3-2.jpg", "ultra-3-3.jpg", "ultra-3-4.jpg", "ultra-3-5.jpg"],
  "ultra-2": ["ultra-2.jpg", "ultra-2-1.jpg"],
  meta: ["meta.jpg", "meta-1.jpg", "meta-2.jpg", "meta-3.jpg", "meta-4.jpg", "meta-5.jpg"],
  "cargador-c": ["cargador-c.jpg", "cargador-c-1.jpg"],
  "cable-lightning": ["cable-lightning.jpg", "cable-lightning-1.jpg"],
  magsafe: ["magsafe.jpg", "magsafe-1.jpg"],
};
const photos = (id) => (PHOTO_FILES[id] || []).map((f) => `img/products/${f}`);
const IMAGE_MAX_WIDTHS = {
  "img/products/max-11.jpg": 736,
  "img/products/max-3.jpg": 736,
  "img/products/max-4.jpg": 736,
  "img/products/max.jpg": 736,
  "img/products/meta-5.jpg": 736,
  "img/products/meta.jpg": 736,
  "img/products/pro2-2.jpg": 640,
  "img/products/series-11-nike-2.jpg": 375,
  "img/reviews/resena1.jpg": 640,
  "img/reviews/resena2.jpg": 640,
  "img/reviews/resena3.jpg": 640,
};
const responsiveImage = (src) => {
  const path = String(src || "");
  if (!/^img\/(products|reviews)\//i.test(path) || !/\.(jpe?g|png|webp)$/i.test(path)) {
    return { src: path, srcset: "", sizes: "" };
  }
  const base = path.replace(/\.(jpe?g|png|webp)$/i, "");
  const maxWidth = IMAGE_MAX_WIDTHS[path.toLowerCase()] || 960;
  const widths = [...new Set([160, 480, maxWidth].filter((width) => width <= maxWidth))];
  return {
    src: `${base}-${maxWidth}.webp`,
    srcset: widths.map((width) => `${base}-${width}.webp ${width}w`).join(", "),
    sizes: "(max-width: 700px) 90vw, (max-width: 1100px) 45vw, 480px",
  };
};

const CONFIG = {
  brand: "Pods Store MX",
  // Dominio público para etiquetas al compartir. Sustituye REEMPLAZAR al publicar.
  siteUrl: "https://podsstoremxx.netlify.app/",

  // Texto exacto de la barra superior.
  holiday: { text: "Feliz Navidad y Próspero Año Nuevo" },

  // Cloudflare Turnstile. Mientras diga REEMPLAZAR no se muestra el widget.
  turnstileSiteKey: "REEMPLAZAR",

  // WhatsApp comercial. Código de país + número, sin espacios ni signos.
  whatsapp: "525650620897",
  currency: "MXN",

  // Correo de contacto (atención, garantías y datos personales).
  email: "airpods.store.mx12@gmail.com",

  // Zonas de entrega (las entregas se acuerdan por WhatsApp; no se publica ninguna dirección privada).
  zones: ["CDMX", "Estaciones del Metro", "Jardines de Morelos", "Real del Valle", "Las Américas (Ecatepec), Tecamac, Zumpango, Santa Clara"],

  // Garantía comercial de la tienda (2 semanas), en días naturales. La tienda responde frente al comprador.
  // La garantía de nuestro proveedor es un asunto interno y no condiciona los derechos del comprador.
  warrantyDays: 14,

  // Pagos aceptados. Se coordinan por WhatsApp; no se procesan en la página.
  payments: ["Efectivo en la entrega", "Transferencia previamente acordada"],

  // Grupo de WhatsApp. Mientras diga REEMPLAZAR, el botón no aparece.
  whatsappGroup: "https://chat.whatsapp.com/CizWKCpZiPYI7hpf8w5yV5",

  // Mayoreo y menudeo.
  // enabled: false = la sección NO se muestra al público.
  // price: null = precio pendiente de confirmar (no se aplica ni se muestra).
  // EDITABLE: cuando confir

  // Datos legales para el aviso de privacidad. Completar antes de publicar.
  legal: {
    razonSocial: "[RAZÓN SOCIAL PENDIENTE]",
    rfc: "[RFC PENDIENTE]",
    domicilio: "[DOMICILIO PENDIENTE]",
  },

  // Modelos. Todos son réplicas Premium.
  // available: false marca el producto como agotado.
  // stock es opcional para uso local; cuando se define como entero, 0 marca Agotado.
  // fit y newest quedan disponibles para futuras recomendaciones.
  products: [
    {
      id: "pro3", fit: "almohadilla", newest: true, available: true,
      name: "AirPods Pro 3",
      tag: "Audífonos",
      price: 429,
      desc: "Réplica Premium.",
      images: ["img/products/pro3-1.jpg", "img/products/Pro3-2.jpg"],
    },
    {
      id: "pro2", fit: "almohadilla", available: true,
      name: "AirPods 2da Generación",
      tag: "Audífonos",
      price: 399,
      desc: "Réplica Premium.",
      images: ["img/products/pro2-1.jpg", "img/products/pro2-2.jpg"],
    },
    {
      id: "gen4", fit: "sin almohadilla", available: true,
      name: "AirPods 4ta Generación",
      tag: "Audífonos",
      price: 419,
      desc: "Réplica Premium.",
      images: ["img/products/gen4-1.jpg", "img/products/gen4.jpg"],
    },
    {
      id: "max", available: true,
      name: "AirPods Max Premium", tag: "Audífonos", price: 2499,
      referencePrice: 2999, referenceVerified: true,
      desc: "Réplica Premium.",
      images: photos("max"),
    },
    {
      id: "series-11-nike", available: true,
      name: "Apple Watch Tipo Series 11 Nike", tag: "Smartwatch", price: 599,
      referencePrice: 799, referenceVerified: true,
      desc: "Réplica Premium.",
      images: photos("series-11-nike"),
    },
    {
      id: "ultra-3", available: true,
      name: "Apple Watch Tipo Ultra 3", tag: "Smartwatch", price: 799,
      referencePrice: 999, referenceVerified: true,
      desc: "Réplica Premium.",
      images: photos("ultra-3"),
    },
    {
      id: "ultra-2", available: true,
      name: "Apple Watch Tipo Ultra 2", tag: "Smartwatch", price: 799,
      referencePrice: 999, referenceVerified: true,
      desc: "Réplica Premium.",
      images: photos("ultra-2"),
    },
    {
      id: "meta", available: true,
      name: "Lentes Tipo Ray-Ban Meta", tag: "Lentes", price: 2499,
      referencePrice: 2999, referenceVerified: true,
      desc: "Réplica Premium.",
      images: photos("meta"),
    },
    {
      id: "cargador-c", available: true,
      name: "Cargador Tipo C a C", tag: "Cargadores", price: 239,
      desc: "Réplica Premium.",
      images: photos("cargador-c"),
    },
    {
      id: "cable-lightning", available: true,
      name: "Cargador USB-C a Lightning", tag: "Cargadores", price: 219,
      desc: "Réplica Premium.",
      images: photos("cable-lightning"),
    },
    {
      id: "magsafe", available: true,
      name: "Cargador MagSafe", tag: "Cargadores", price: 249,
      desc: "Réplica Premium.",
      images: photos("magsafe"),
    },
  ],

  // Los paquetes se crean en Supabase desde la pestaña Paquetes del panel.
  bundles: [],

  // Mensajes de compradores (publicados con su permiso). rating: calificación que dio el cliente.
  // Backend (Supabase): reseñas con aprobación y chat con el equipo.
  // Pega aquí la URL y la clave pública (anon) de tu proyecto. Ver backend/LEEME-BACKEND.md.
  // Mientras digan REEMPLAZAR, la web funciona sin backend.
  backend: { url: "https://turqfphekcgbzvkaulqh.supabase.co", anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR1cnFmcGhla2NnYnp2a2F1bHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwNjUxMjEsImV4cCI6MjExMTY0MTEyMX0.AnRS3xtcdfc1uRr56qxoWSR63udyphyKj2-nqJ_8yZA"},

  reviews: [
    { src: "img/reviews/resena1.jpg", rating: 4.9 },
    { src: "img/reviews/resena2.jpg", rating: 4.8 },
    { src: "img/reviews/resena3.jpg", rating: 5 },
  ],

  // Redes sociales: URL completa. Vacío = no se muestra.
  social: {
    instagram: "https://www.instagram.com/pods_marked_0?cplk=dm1qYzQ1emxoc3J0",
    facebook: "https://www.facebook.com/profile.php?id=61595998046683",
    tiktok: "https://www.tiktok.com/@podsstoremx_12?lang=es-419",
  },
};
