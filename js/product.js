const fmt = new Intl.NumberFormat("es-MX", { style: "currency", currency: CONFIG.currency, maximumFractionDigits: 0 });
const $ = (id) => document.getElementById(id);
const waLink = (text) => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}`;
const refShown = (p) => Boolean(p.referencePrice) && p.referenceVerified === true;
const priceHTML = (p) => (refShown(p)
  ? `<span class="price-wrap"><s class="price-old">${fmt.format(p.referencePrice)}</s><span class="price">${fmt.format(p.price)}</span></span>`
  : `<span class="price">${fmt.format(p.price)}</span>`);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const absUrl = (src) => new URL(src, document.baseURI).href;

const params = new URLSearchParams(location.search);
let products = CONFIG.products.slice();
let product = products.find((p) => p.id === params.get("id")) || products[0];
document.title = `${product.name} | ${CONFIG.brand}`;
$("crumbName").textContent = product.name;

function rememberProduct(id) {
  try {
    const recent = JSON.parse(localStorage.getItem("pods-recent-v1") || "[]");
    localStorage.setItem("pods-recent-v1", JSON.stringify([id, ...recent.filter((savedId) => savedId !== id && products.some((p) => p.id === savedId))].slice(0, 4)));
  } catch (_) {}
}

function availLabel(p) {
  return p.available === false || (Number.isInteger(p.stock) && p.stock <= 0)
    ? `<span class="avail off"><i></i> Agotado</span>`
    : `<span class="avail"><i></i> Disponible</span>`;
}

function render() {
  document.title = `${product.name} | ${CONFIG.brand}`;
  $("crumbName").textContent = product.name;
  updateShareMetadata();
  const images = product.images || [];
  const thumbs = images
    .map((src, i) => {
      const image = responsiveImage(src);
      return `<button class="thumb ${i === 0 ? "on" : ""}" data-i="${i}" aria-label="Ver foto ${i + 1}"><img src="${image.src}" srcset="${image.srcset}" sizes="64px" alt="" width="64" height="64" loading="lazy" decoding="async" onerror="this.parentElement.remove()"></button>`;
    })
    .join("");
  const mainImage = images.length ? responsiveImage(images[0]) : null;

  $("product").innerHTML = `
    <div class="pdp">
      ${images.length ? `<div class="gallery">
        ${images[0] ? `<div class="main-img" style="--bg:url('${absUrl(mainImage.src)}')">${images.length > 1 ? '<button type="button" class="gallery-arrow prev" aria-label="Foto anterior">‹</button>' : ""}<img id="mainImg" src="${mainImage.src}" srcset="${mainImage.srcset}" sizes="(max-width: 700px) 100vw, 50vw" width="960" height="1200" decoding="async" alt="${esc(product.name)}, foto 1" onerror="this.closest('.gallery').remove()">${images.length > 1 ? '<button type="button" class="gallery-arrow next" aria-label="Foto siguiente">›</button>' : ""}</div>` : ""}
        ${images.length > 1 ? `<div class="thumbs" role="group" aria-label="Fotos del producto">${thumbs}</div>` : ""}
      </div>` : ""}

      <div class="buy">
        <p class="tag">${esc(product.tag)}</p>
        <h1>${esc(product.name)}</h1>
        ${availLabel(product)}
        <p class="price-line">${priceHTML(product)}</p>
        <p class="muted">Precio en pesos mexicanos. Réplica Premium de terceros.</p>

        <div class="qty-row">
          <label for="qty">Cantidad</label>
          <div class="qty-box">
            <button id="minus" aria-label="Quitar uno">−</button>
            <input id="qty" type="number" min="1" max="10" value="1" readonly>
            <button id="plus" aria-label="Agregar uno">+</button>
          </div>
        </div>

        <a class="btn primary block" id="buyWa" href="#" target="_blank" rel="noopener">Consultar por WhatsApp</a>
        <a class="btn ghost block product-share" id="shareWa" href="#" target="_blank" rel="noopener">Compartir por WhatsApp</a>
        <button class="btn ghost block" id="copyLink" type="button">Copiar enlace del producto</button>
        <p class="note" id="copyNote" role="status" aria-live="polite"></p>

        <p class="desc">${esc(product.desc)}</p>

        <details class="acc" open>
          <summary>Qué incluye</summary>
          <p>Lo que incluye cada modelo se confirma por WhatsApp antes de tu compra.</p>
        </details>
        <details class="acc">
          <summary>Pagos y entregas</summary>
          <p>Los pagos no se procesan en esta página: se coordinan por WhatsApp. Efectivo en la entrega o transferencia previamente acordada.</p>
          <p>Envíos a todo México y entregas presenciales en CDMX. El costo, los plazos y el punto de entrega se confirman por WhatsApp antes de tu compra.</p>
        </details>
        <details class="acc">
          <summary>Garantía y soporte</summary>
          <p>Garantía comercial de ${CONFIG.warrantyDays} días naturales. Para solicitar atención, consulta <a href="garantia.html">Garantía y soporte</a>.</p>
        </details>
      </div>
    </div>`;

  updateBuyLink();
}

function updateBuyLink() {
  const qty = Number($("qty").value);
  const available = product.available !== false && !(Number.isInteger(product.stock) && product.stock <= 0);
  const text = `Hola, ${CONFIG.brand}. Quiero comprar ${qty} × ${product.name} (${fmt.format(product.price * qty)} MXN). ¿Hay disponibilidad?`;
  $("buyWa").href = available ? waLink(text) : "#";
  $("buyWa").textContent = available ? "Consultar por WhatsApp" : "Agotado";
  $("buyWa").setAttribute("aria-disabled", String(!available));
  $("shareWa").href = waLink(`Hola, te comparto ${product.name} por ${fmt.format(product.price)}: ${location.href}`);
  $("shareWa").dataset.waShare = product.id;
}

function updateShareMetadata() {
  const base = CONFIG.siteUrl && !/REEMPLAZAR/i.test(CONFIG.siteUrl)
    ? `${CONFIG.siteUrl.replace(/\/+$/, "")}/`
    : document.baseURI;
  const url = new URL(`producto.html?id=${encodeURIComponent(product.id)}`, base).href;
  const title = `${product.name} | ${fmt.format(product.price)} | ${CONFIG.brand}`;
  const description = `${product.name} · ${fmt.format(product.price)} MXN`;
  const image = product.images?.[0] ? absUrl(product.images[0]) : "";
  document.title = `${product.name} | ${CONFIG.brand}`;
  const setMeta = (selector, value) => {
    const element = document.querySelector(selector);
    if (!element) return;
    if (value) element.setAttribute("content", value);
    else element.removeAttribute("content");
  };
  setMeta('meta[property="og:title"]', title);
  setMeta('meta[property="og:description"]', description);
  setMeta('meta[property="og:url"]', url);
  setMeta('meta[property="og:image"]', image);
  setMeta('meta[name="twitter:title"]', title);
  setMeta('meta[name="twitter:description"]', description);
  setMeta('meta[name="twitter:image"]', image);
  setMeta('meta[name="description"]', description);
}

function setMain(i) {
  const images = product.images || [];
  const idx = ((i % images.length) + images.length) % images.length;
  const main = $("mainImg");
  if (!main) return;
  const responsive = responsiveImage(images[idx]);
  main.src = responsive.src;
  main.srcset = responsive.srcset;
  main.sizes = "(max-width: 700px) 100vw, 50vw";
  main.alt = `${product.name}, foto ${idx + 1}`;
  main.closest(".main-img").classList.remove("zoomed");
  main.closest(".main-img").style.setProperty("--bg", `url("${absUrl(images[idx])}")`);
  document.querySelectorAll(".thumb").forEach((t, k) => t.classList.toggle("on", k === idx));
}

// Galería y cantidad
document.addEventListener("click", (e) => {
  const thumb = e.target.closest(".thumb");
  if (thumb) setMain(Number(thumb.dataset.i));

  if (e.target.id === "plus") {
    const max = Number.isInteger(product.stock) ? Math.min(10, product.stock) : 10;
    $("qty").value = Math.min(max, Number($("qty").value) + 1);
    updateBuyLink();
  }
  if (e.target.id === "minus") {
    $("qty").value = Math.max(1, Number($("qty").value) - 1);
    updateBuyLink();
  }
  if (e.target.closest(".gallery-arrow.prev")) setMain((Number(document.querySelector(".thumb.on")?.dataset.i) || 0) - 1);
  if (e.target.closest(".gallery-arrow.next")) setMain((Number(document.querySelector(".thumb.on")?.dataset.i) || 0) + 1);
  if (e.target.id === "mainImg") e.target.closest(".main-img").classList.toggle("zoomed");
  if (e.target.id === "copyLink") {
    navigator.clipboard?.writeText(location.href)
      .then(() => ($("copyNote").textContent = "Enlace copiado."))
      .catch(() => ($("copyNote").textContent = "Selecciona la barra de direcciones para copiar el enlace."));
  }
  if (e.target.closest("#buyWa") && $("buyWa").getAttribute("aria-disabled") === "true") e.preventDefault();
});

let swipeStartX = null;
document.addEventListener("touchstart", (e) => {
  if (e.target.closest(".main-img")) swipeStartX = e.touches[0].clientX;
}, { passive: true });
document.addEventListener("touchend", (e) => {
  if (swipeStartX == null || !e.target.closest(".main-img")) return;
  const delta = e.changedTouches[0].clientX - swipeStartX;
  if (Math.abs(delta) > 35) setMain((Number(document.querySelector(".thumb.on")?.dataset.i) || 0) + (delta < 0 ? 1 : -1));
  swipeStartX = null;
}, { passive: true });

// Otros modelos
function renderRelated() {
  const others = products.filter((p) => p.id !== product.id);
  $("related").innerHTML = others.map((p) => `
    <article class="card">
      ${(p.images || [])[0] ? `<div class="card-img" style="--bg:url('${absUrl(responsiveImage(p.images[0]).src)}')"><img src="${responsiveImage(p.images[0]).src}" srcset="${responsiveImage(p.images[0]).srcset}" sizes="(max-width: 600px) 90vw, (max-width: 900px) 45vw, 300px" width="960" height="1200" alt="${esc(p.name)}" loading="lazy" decoding="async" onerror="this.parentElement.remove()"></div>` : `<div class="card-img card-ph" aria-hidden="true"><span>${esc(p.tag)}</span></div>`}
      <div class="card-meta">${availLabel(p)}<span class="tag">Réplica Premium</span></div>
      <h3><a href="producto.html?id=${p.id}">${esc(p.name)}</a></h3>
      <div class="card-foot">
        ${priceHTML(p)}
        <a class="add" href="producto.html?id=${p.id}">Ver producto</a>
      </div>
    </article>`).join("");
}

// Pie de página
$("year").textContent = new Date().getFullYear();
document.querySelectorAll("[data-wa]").forEach((el) => (el.href = waLink(`Hola, ${CONFIG.brand}. Tengo una duda sobre los modelos.`)));
document.querySelectorAll("[data-phone]").forEach((el) => (el.textContent = "+" + CONFIG.whatsapp.replace(/^(\d{2})(\d{2})(\d{4})(\d{4})$/, "$1 $2 $3 $4")));
document.querySelectorAll("[data-social]").forEach((el) => {
  const url = CONFIG.social[el.dataset.social];
  el.hidden = !url;
  if (url) el.href = url;
});
document.querySelectorAll("[data-email]").forEach((el) => {
  el.hidden = !CONFIG.email;
  if (CONFIG.email) {
    el.href = `mailto:${CONFIG.email}`;
    el.textContent = CONFIG.email;
  }
});
const groupReady = !CONFIG.whatsappGroup.includes("REEMPLAZAR");
document.querySelectorAll("[data-group]").forEach((el) => {
  el.hidden = !groupReady;
  if (groupReady) el.href = CONFIG.whatsappGroup;
});

// Menú hamburguesa en celular
document.querySelectorAll(".menu-btn").forEach((btn) => {
  const header = btn.closest("header");
  const setOpen = (open) => {
    header.classList.toggle("menu-open", open);
    btn.setAttribute("aria-expanded", String(open));
    btn.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
  };
  btn.addEventListener("click", () => setOpen(!header.classList.contains("menu-open")));
  header.querySelectorAll(".links a").forEach((a) => a.addEventListener("click", () => setOpen(false)));
});

render();
renderRelated();
if (window.PSB?.ready) {
  PSB.fetchProducts().then((remoteProducts) => {
    if (remoteProducts?.length) {
      products = remoteProducts;
      product = products.find((p) => p.id === params.get("id")) || products[0];
      render();
      renderRelated();
    }
    rememberProduct(product.id);
    PSB.trackEvent("product_view", product.id);
  });
} else rememberProduct(product.id);
