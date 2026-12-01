// ===== Panel de administración =====
// Entras con Facebook. Solo las cuentas listadas en la tabla "admins" pueden moderar.
(function () {
  const $ = (id) => document.getElementById(id);
  const status = $("status");
  const cfg = (typeof CONFIG !== "undefined" && CONFIG.backend) || {};

  if (!cfg.url || /REEMPLAZAR/.test(cfg.url + cfg.anonKey) || typeof supabase === "undefined") {
    status.textContent = "Falta configurar el backend: pega la URL y la clave en js/config.js (ver backend/LEEME-BACKEND.md).";
    return;
  }

  const sb = supabase.createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: true, storageKey: "ps-admin-auth" },
  });
  const dateFmt = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const orderStates = ["nuevo", "confirmado", "entregado", "cancelado"];
  const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);
  let currentChat = null;
  let timer = null;
  let ordersCache = [];
  const money = (amount) => new Intl.NumberFormat("es-MX", { style: "currency", currency: CONFIG.currency || "MXN", maximumFractionDigits: 0 }).format(Number(amount) || 0);
  const dateOnly = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

  const btn = (text, cls, onClick) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.textContent = text;
    b.addEventListener("click", onClick);
    return b;
  };

  // ----- Sesión -----
  $("loginBtn").addEventListener("click", () => {
    sb.auth.signInWithOAuth({
      provider: "facebook",
      options: { redirectTo: location.href.split("?")[0].split("#")[0] },
    });
  });
  $("logoutBtn").addEventListener("click", async () => {
    await sb.auth.signOut();
    location.reload();
  });

  async function start() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) {
      status.textContent = "Entra con tu cuenta de Facebook para moderar reseñas y responder chats.";
      $("loginBtn").hidden = false;
      return;
    }
    $("logoutBtn").hidden = false;
    const { data, error } = await sb.from("admins").select("user_id").eq("user_id", session.user.id);
    if (error || !data || !data.length) {
      status.textContent = "Esta cuenta no está autorizada para moderar. Agrégala en la tabla admins de Supabase.";
      return;
    }
    status.textContent = "";
    $("panel").hidden = false;
    await Promise.all([loadSummary(), loadOrders(), loadProducts(), loadPending(), loadChats(), loadBundles(), loadQuotes(), loadQuickReplies(), loadCoupons(), loadSettings()]);
    timer = setInterval(() => { if (!document.hidden) { loadChats(); if (currentChat) openChat(currentChat); } }, 8000);
  }

  // ----- Pestañas -----
  document.querySelectorAll(".adm-tabs button").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".adm-tabs button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      document.querySelectorAll(".adm-tab").forEach((tab) => { tab.hidden = tab.id !== `tab-${b.dataset.tab}`; });
    });
  });

  async function loadSummary() {
    const now = Date.now();
    const since7 = new Date(now - 7 * 86400000).toISOString();
    const since30 = new Date(now - 30 * 86400000).toISOString();
    const monthStart = new Date();
    monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
    const [last7, last30, views, clicks, monthOrders] = await Promise.all([
      sb.from("events").select("id", { count: "exact", head: true }).gte("created_at", since7),
      sb.from("events").select("id", { count: "exact", head: true }).gte("created_at", since30),
      sb.from("events").select("product_id").eq("type", "product_view").gte("created_at", since30).not("product_id", "is", null).limit(10000),
      sb.from("events").select("id", { count: "exact", head: true }).eq("type", "whatsapp_open").gte("created_at", since30),
      sb.from("orders").select("id,total,items,status").gte("created_at", monthStart.toISOString()).in("status", ["confirmado", "entregado"]).limit(10000),
    ]);
    $("events7").textContent = last7.error ? "No disponible" : last7.count ? String(last7.count) : "Sin datos";
    $("events30").textContent = last30.error ? "No disponible" : last30.count ? String(last30.count) : "Sin datos";
    $("whatsappClicks").textContent = clicks.error ? "No disponible" : clicks.count ? String(clicks.count) : "Sin datos";
    const counts = new Map();
    (views.data || []).forEach((event) => counts.set(event.product_id, (counts.get(event.product_id) || 0) + 1));
    const ids = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id]) => id);
    const namesQuery = ids.length ? await sb.from("products").select("id,name").in("id", ids) : { data: [] };
    const names = new Map((namesQuery.data || []).map((p) => [p.id, p.name]));
    const top = $("topProducts");
    top.replaceChildren();
    if (!ids.length) {
      const li = document.createElement("li"); li.className = "adm-empty"; li.textContent = views.error ? "No se pudieron leer los eventos. Ejecuta las migraciones de productos y eventos." : "Todavía no hay vistas de productos registradas."; top.append(li);
    } else ids.forEach((id) => {
      const li = document.createElement("li");
      li.textContent = `${names.get(id) || id} · ${counts.get(id)} vistas`;
      top.append(li);
    });

    const sales = monthOrders.data || [];
    const salesTotal = sales.reduce((sum, order) => sum + Number(order.total || 0), 0);
    $("salesMonth").textContent = monthOrders.error ? "No disponible" : sales.length ? money(salesTotal) : "Sin datos";
    $("ordersMonth").textContent = monthOrders.error ? "No disponible" : sales.length ? String(sales.length) : "Sin datos";
    $("averageTicket").textContent = monthOrders.error ? "No disponible" : sales.length ? money(salesTotal / sales.length) : "Sin datos";
    const soldCounts = new Map();
    sales.forEach((order) => (Array.isArray(order.items) ? order.items : []).forEach((item) => {
      const quantity = Number(item.cantidad) || 0;
      if (item.tipo === "paquete" && Array.isArray(item.product_ids)) {
        item.product_ids.forEach((productId) => soldCounts.set(productId, (soldCounts.get(productId) || 0) + quantity));
      } else if (item.id) soldCounts.set(item.id, (soldCounts.get(item.id) || 0) + quantity);
    }));
    const bestSelling = $("bestSelling");
    bestSelling.replaceChildren();
    const bestIds = [...soldCounts].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id]) => id);
    if (monthOrders.error) {
      const li = document.createElement("li"); li.className = "adm-empty"; li.textContent = "No se pudieron leer las ventas del mes."; bestSelling.append(li);
    } else if (!bestIds.length) {
      const li = document.createElement("li"); li.className = "adm-empty"; li.textContent = "Todavía no hay ventas de productos registradas este mes."; bestSelling.append(li);
    } else {
      const soldNames = await sb.from("products").select("id,name").in("id", bestIds);
      const nameById = new Map((soldNames.data || []).map((product) => [product.id, product.name]));
      bestIds.forEach((id) => {
        const li = document.createElement("li"); li.textContent = `${nameById.get(id) || id} · ${soldCounts.get(id)} piezas`; bestSelling.append(li);
      });
    }
  }

  async function loadOrders() {
    const { data, error } = await sb.from("orders").select("id,created_at,customer_name,items,total,discount,coupon_code,status,warranty_until,notes").order("created_at", { ascending: false }).limit(500);
    const list = $("ordersList");
    list.replaceChildren();
    if (error || !data) {
      $("monthTotal").textContent = "Total del mes: —";
      const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No se pudieron cargar los pedidos. Ejecuta backend/migrations/002_orders.sql y las migraciones de catálogo e inventario."; list.append(p); return;
    }
    ordersCache = data;
    updateMonthTotal();
    renderOrders();
  }

  function updateMonthTotal() {
    const now = new Date();
    const monthOrders = ordersCache.filter((o) => {
      const d = new Date(o.created_at);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && o.status !== "cancelado";
    });
    const total = monthOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);
    $("monthTotal").textContent = monthOrders.length ? `Total del mes: ${money(total)}` : "Total del mes: Sin datos";
  }

  function renderOrders() {
    const list = $("ordersList");
    list.replaceChildren();
    const query = $("orderSearch").value.trim().toLocaleLowerCase("es-MX");
    const rows = ordersCache.filter((o) => !query || String(o.customer_name || "").toLocaleLowerCase("es-MX").includes(query) || o.id.toLowerCase().includes(query));
    if (!rows.length) {
      const empty = document.createElement("p"); empty.className = "adm-empty"; empty.textContent = query ? "No encontramos pedidos con esa búsqueda." : "Todavía no hay pedidos."; list.append(empty); return;
    }
    rows.forEach((order) => {
      const card = document.createElement("article"); card.className = "adm-card order-card";
      const head = document.createElement("div"); head.className = "adm-card-head";
      const title = document.createElement("strong"); title.textContent = order.customer_name || "Cliente sin nombre";
      const date = document.createElement("span"); date.textContent = dateFmt.format(new Date(order.created_at));
      head.append(title, date);
      const number = document.createElement("small"); number.className = "order-id"; number.textContent = `Pedido ${order.id}`;
      const items = document.createElement("ul"); items.className = "order-items";
      (Array.isArray(order.items) ? order.items : []).forEach((item) => {
        const li = document.createElement("li"); li.textContent = `${item.nombre || item.id} × ${item.cantidad} · ${money(Number(item.precio) * Number(item.cantidad))}`; items.append(li);
      });
      const total = document.createElement("strong"); total.textContent = `Total: ${money(order.total)}`;
      if (Number(order.discount) > 0) { const discount = document.createElement("small"); discount.textContent = `Descuento${order.coupon_code ? ` · ${order.coupon_code}` : ""}: ${money(order.discount)}`; card.append(discount); }
      const notes = document.createElement("p"); notes.textContent = order.notes || ""; notes.hidden = !order.notes;
      const controls = document.createElement("div"); controls.className = "adm-order-controls";
      const stateLabel = document.createElement("label"); stateLabel.textContent = "Estado";
      const state = document.createElement("select"); state.setAttribute("aria-label", `Estado del pedido ${order.id}`);
      orderStates.forEach((value) => { const option = document.createElement("option"); option.value = value; option.textContent = value[0].toLocaleUpperCase("es-MX") + value.slice(1); option.selected = order.status === value; state.append(option); });
      state.addEventListener("change", () => saveOrder(order, state.value)); stateLabel.append(state);
      const warrantyLabel = document.createElement("label"); warrantyLabel.textContent = "Garantía hasta";
      const warranty = document.createElement("input"); warranty.type = "date"; warranty.value = order.warranty_until || ""; warrantyLabel.append(warranty);
      warranty.addEventListener("change", () => saveOrder(order, order.status, warranty.value || null));
      const validity = document.createElement("small"); validity.className = "warranty-state"; validity.textContent = warranty.value && warranty.value >= dateOnly(new Date()) ? "Garantía vigente" : warranty.value ? "Garantía vencida" : "Sin fecha de garantía";
      controls.append(stateLabel, warrantyLabel, validity);
      card.append(head, number, items, total, notes, controls); list.append(card);
    });
  }

  async function saveOrder(order, nextStatus, warrantyDate) {
    const updates = { status: nextStatus };
    if (nextStatus === "entregado" && order.status !== "entregado") {
      const until = new Date(); until.setDate(until.getDate() + (Number(CONFIG.warrantyDays) || 0));
      updates.warranty_until = dateOnly(until);
    } else if (warrantyDate !== undefined) updates.warranty_until = warrantyDate;
    const { error } = await sb.from("orders").update(updates).eq("id", order.id);
    if (error) { alert("No se pudo actualizar el pedido. Revisa la sesión y las políticas RLS."); return; }
    await loadOrders();
  }

  async function loadProducts() {
    const { data, error } = await sb.from("products").select("id,name,tag,price,available,stock,desc,offer_until,sort").order("sort", { ascending: true });
    const list = $("productsList"); list.replaceChildren();
    if (error || !data) {
      const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No se pudo cargar el catálogo. Ejecuta backend/migrations/003_products_events.sql y 004_stock.sql en Supabase."; list.append(p); return;
    }
    data.forEach((product) => {
      const card = document.createElement("article"); card.className = "adm-card product-edit-card";
      const heading = document.createElement("h3"); heading.textContent = product.name; card.append(heading);
      const priceLabel = document.createElement("label"); priceLabel.textContent = "Precio (MXN)";
      const price = document.createElement("input"); price.type = "number"; price.min = "0"; price.step = "1"; price.value = product.price; priceLabel.append(price);
      const availableLabel = document.createElement("label"); availableLabel.className = "adm-check";
      const available = document.createElement("input"); available.type = "checkbox"; available.checked = product.available;
      availableLabel.append(available, document.createTextNode("Disponible"));
      const stockLabel = document.createElement("label"); stockLabel.textContent = "Existencias";
      const stock = document.createElement("input"); stock.type = "number"; stock.min = "0"; stock.step = "1"; stock.value = product.stock; stock.required = true; stockLabel.append(stock);
      const descLabel = document.createElement("label"); descLabel.textContent = "Descripción";
      const desc = document.createElement("textarea"); desc.rows = 3; desc.value = product.desc || ""; descLabel.append(desc);
      const offerLabel = document.createElement("label"); offerLabel.textContent = "Oferta hasta";
      const offer = document.createElement("input"); offer.type = "date"; offer.value = product.offer_until || ""; offerLabel.append(offer);
      const message = document.createElement("small"); message.className = "adm-save-msg";
      const save = btn("Guardar cambios", "btn primary", async () => {
        if (!Number.isFinite(Number(price.value)) || Number(price.value) < 0) { message.textContent = "Escribe un precio válido."; return; }
        if (!Number.isInteger(Number(stock.value)) || Number(stock.value) < 0) { message.textContent = "Escribe existencias como entero igual o mayor que cero."; return; }
        save.disabled = true; message.textContent = "Guardando…";
        const { error: saveError } = await sb.from("products").update({ price: Number(price.value), available: available.checked, stock: Number(stock.value), desc: desc.value.trim(), offer_until: offer.value || null }).eq("id", product.id);
        save.disabled = false; message.textContent = saveError ? "No se guardó. Revisa los permisos." : "Cambios guardados.";
      });
      card.append(priceLabel, stockLabel, availableLabel, descLabel, offerLabel, save, message); list.append(card);
    });
  }

  async function loadBundles() {
    const { data, error } = await sb.from("bundles").select("id,name,product_ids,price,image,available,sort").order("sort", { ascending: true });
    const list = $("bundlesList"); list.replaceChildren();
    if (error || !data) { const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No se pudieron cargar los paquetes. Ejecuta backend/migrations/005_bundles.sql."; list.append(p); return; }
    if (!data.length) { const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "Todavía no hay paquetes."; list.append(p); }
    data.forEach((bundle) => {
      const card = document.createElement("article"); card.className = "adm-card editor-form";
      const heading = document.createElement("h3"); heading.textContent = bundle.name; card.append(heading);
      const name = document.createElement("input"); name.value = bundle.name; name.maxLength = 120; name.setAttribute("aria-label", "Nombre del paquete");
      const ids = document.createElement("input"); ids.value = (bundle.product_ids || []).join(", "); ids.setAttribute("aria-label", "IDs de los productos");
      const price = document.createElement("input"); price.type = "number"; price.min = "0"; price.step = "0.01"; price.value = bundle.price; price.setAttribute("aria-label", "Precio del paquete");
      const image = document.createElement("input"); image.value = bundle.image || ""; image.setAttribute("aria-label", "Ruta o URL de imagen");
      const sort = document.createElement("input"); sort.type = "number"; sort.step = "1"; sort.value = bundle.sort; sort.setAttribute("aria-label", "Orden");
      const available = document.createElement("input"); available.type = "checkbox"; available.checked = bundle.available;
      const availableLabel = document.createElement("label"); availableLabel.className = "adm-check"; availableLabel.append(available, document.createTextNode("Disponible"));
      const message = document.createElement("small"); message.className = "adm-save-msg";
      const save = btn("Guardar", "btn primary", async () => {
        const productIds = ids.value.split(",").map((id) => id.trim()).filter(Boolean);
        if (!name.value.trim() || !productIds.length || !Number.isFinite(Number(price.value)) || Number(price.value) < 0) { message.textContent = "Completa el nombre, los productos y un precio válido."; return; }
        const { error: saveError } = await sb.from("bundles").update({ name: name.value.trim(), product_ids: productIds, price: Number(price.value), image: image.value.trim() || null, available: available.checked, sort: Number(sort.value) || 0 }).eq("id", bundle.id);
        message.textContent = saveError ? "No se guardó. Revisa los permisos y los IDs." : "Cambios guardados.";
        if (!saveError) await loadBundles();
      });
      const remove = btn("Eliminar", "btn ghost", async () => {
        if (!confirm(`¿Eliminar el paquete ${bundle.name}?`)) return;
        const { error: deleteError } = await sb.from("bundles").delete().eq("id", bundle.id);
        if (deleteError) message.textContent = "No se pudo eliminar."; else await loadBundles();
      });
      [name, ids, price, image, sort].forEach((input) => card.append(input));
      card.append(availableLabel, save, remove, message); list.append(card);
    });
  }

  $("bundleForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget; const values = new FormData(form); const message = $("bundleMsg");
    const productIds = String(values.get("product_ids") || "").split(",").map((id) => id.trim()).filter(Boolean);
    if (!productIds.length || !Number.isFinite(Number(values.get("price"))) || Number(values.get("price")) < 0) { message.textContent = "Completa los productos y un precio válido."; return; }
    const { error } = await sb.from("bundles").upsert({ id: String(values.get("id")).trim(), name: String(values.get("name")).trim(), product_ids: productIds, price: Number(values.get("price")), image: String(values.get("image") || "").trim() || null, available: values.get("available") === "on", sort: Number(values.get("sort")) || 0 });
    message.textContent = error ? "No se pudo guardar el paquete. Revisa IDs y permisos." : "Paquete guardado.";
    if (!error) { form.reset(); await loadBundles(); }
  });

  async function loadQuotes() {
    const { data, error } = await sb.from("quotes").select("id,created_at,name,company,whatsapp,city,product_id,approximate_quantity,comments,status").order("created_at", { ascending: false }).limit(500);
    const list = $("quotesList"); list.replaceChildren();
    if (error || !data) { const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No se pudieron leer las cotizaciones. Ejecuta backend/migrations/006_quotes.sql."; list.append(p); return; }
    if (!data.length) { const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "Todavía no hay cotizaciones."; list.append(p); return; }
    const productIds = [...new Set(data.map((quote) => quote.product_id).filter(Boolean))];
    const productNames = productIds.length ? await sb.from("products").select("id,name").in("id", productIds) : { data: [] };
    const productNameById = new Map((productNames.data || []).map((product) => [product.id, product.name]));
    data.forEach((quote) => {
      const card = document.createElement("article"); card.className = "adm-card";
      const title = document.createElement("h3"); title.textContent = quote.name; card.append(title);
      const detail = document.createElement("p"); detail.textContent = [quote.company, quote.whatsapp, quote.city, `${productNameById.get(quote.product_id) || quote.product_id} · ${quote.approximate_quantity} piezas`, quote.comments].filter(Boolean).join(" · "); card.append(detail);
      const date = document.createElement("small"); date.textContent = dateFmt.format(new Date(quote.created_at)); card.append(date);
      const state = document.createElement("select"); state.setAttribute("aria-label", "Estado de cotización");
      ["nueva", "contactada", "cerrada"].forEach((value) => { const option = document.createElement("option"); option.value = value; option.textContent = value[0].toLocaleUpperCase("es-MX") + value.slice(1); option.selected = quote.status === value; state.append(option); });
      state.addEventListener("change", async () => { const { error: updateError } = await sb.from("quotes").update({ status: state.value }).eq("id", quote.id); if (updateError) alert("No se pudo actualizar la cotización."); });
      card.append(state); list.append(card);
    });
  }

  async function loadQuickReplies() {
    const { data, error } = await sb.from("quick_replies").select("id,title,body,sort").order("sort", { ascending: true });
    const list = $("quickRepliesList"); list.replaceChildren();
    if (error || !data) { const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No se pudieron cargar las respuestas rápidas. Ejecuta backend/migrations/007_quick_replies.sql."; list.append(p); return; }
    data.forEach((reply) => {
      const card = document.createElement("article"); card.className = "adm-card quick-reply-card";
      const heading = document.createElement("h3"); heading.textContent = reply.title;
      const title = document.createElement("input"); title.value = reply.title; title.maxLength = 100; title.setAttribute("aria-label", "Título de respuesta rápida");
      const body = document.createElement("textarea"); body.value = reply.body || ""; body.rows = 3; body.maxLength = 1000; body.setAttribute("aria-label", `Texto de ${reply.title}`);
      const sort = document.createElement("input"); sort.type = "number"; sort.step = "1"; sort.value = reply.sort; sort.setAttribute("aria-label", "Orden");
      const message = document.createElement("small"); message.className = "adm-save-msg";
      const insert = btn(`Insertar: ${reply.title}`, "btn ghost", () => { $("replyText").value = body.value; $("replyText").focus(); });
      const save = btn("Guardar plantilla", "btn primary", async () => {
        if (!title.value.trim()) { message.textContent = "Escribe un título para la plantilla."; return; }
        const { error: updateError } = await sb.from("quick_replies").update({ title: title.value.trim(), body: body.value, sort: Number(sort.value) || 0 }).eq("id", reply.id);
        message.textContent = updateError ? "No se guardó. Revisa el título y los permisos." : "Plantilla guardada.";
        if (!updateError) await loadQuickReplies();
      });
      card.append(heading, title, body, sort, insert, save, message); list.append(card);
    });
    if (!data.length) { const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No hay plantillas. Ejecuta la migración para crear los títulos iniciales."; list.append(p); }
  }

  $("addQuickReply").addEventListener("click", async () => {
    const title = prompt("Título de la nueva plantilla:");
    if (!title?.trim()) return;
    const id = title.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
    if (!id) return;
    const { error } = await sb.from("quick_replies").insert({ id, title: title.trim(), body: "", sort: 99 });
    if (error) alert("No se pudo crear la plantilla. El título puede estar repetido."); else await loadQuickReplies();
  });

  async function loadCoupons() {
    const { data, error } = await sb.from("coupons").select("code,type,value,valid_from,valid_until,max_uses,uses").order("code");
    const list = $("couponsList"); list.replaceChildren();
    if (error || !data) { const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No se pudieron cargar los cupones. Ejecuta backend/migrations/009_coupons.sql."; list.append(p); return; }
    if (!data.length) { const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "Todavía no hay cupones."; list.append(p); }
    data.forEach((coupon) => {
      const card = document.createElement("article"); card.className = "adm-card";
      const title = document.createElement("h3"); title.textContent = coupon.code;
      const dates = [coupon.valid_from, coupon.valid_until].filter(Boolean).join(" · ") || "Sin fechas límite";
      const detail = document.createElement("p"); detail.textContent = `${coupon.type === "percent" ? `${coupon.value}%` : money(coupon.value)} · ${coupon.uses} usos${coupon.max_uses == null ? "" : ` de ${coupon.max_uses}`} · ${dates}`;
      const edit = btn("Editar", "btn ghost", () => {
        const form = $("couponForm"); form.elements.code.value = coupon.code; form.elements.type.value = coupon.type; form.elements.value.value = coupon.value;
        form.elements.valid_from.value = coupon.valid_from || ""; form.elements.valid_until.value = coupon.valid_until || ""; form.elements.max_uses.value = coupon.max_uses ?? "";
        form.scrollIntoView({ block: "center" });
      });
      const remove = btn("Eliminar", "btn ghost", async () => { if (!confirm(`¿Eliminar el cupón ${coupon.code}?`)) return; const { error: deleteError } = await sb.from("coupons").delete().eq("code", coupon.code); if (deleteError) alert("No se pudo eliminar el cupón."); else await loadCoupons(); });
      card.append(title, detail, edit, remove); list.append(card);
    });
  }

  $("couponForm").addEventListener("submit", async (event) => {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); const message = $("couponMsg");
    const code = String(data.get("code") || "").trim().toUpperCase(); const type = String(data.get("type")); const value = Number(data.get("value"));
    if (!code || !Number.isFinite(value) || value <= 0 || (type === "percent" && value > 100)) { message.textContent = "Revisa el código y el valor del cupón."; return; }
    if (data.get("valid_from") && data.get("valid_until") && data.get("valid_until") < data.get("valid_from")) { message.textContent = "La fecha final debe ser igual o posterior a la inicial."; return; }
    const { error } = await sb.from("coupons").upsert({ code, type, value, valid_from: data.get("valid_from") || null, valid_until: data.get("valid_until") || null, max_uses: data.get("max_uses") ? Number(data.get("max_uses")) : null }, { onConflict: "code" });
    message.textContent = error ? "No se pudo guardar el cupón." : "Cupón guardado."; if (!error) await loadCoupons();
  });

  async function loadSettings() {
    const { data, error } = await sb.from("site_settings").select("key,value");
    if (error || !data) { $("announcementMsg").textContent = "Ejecuta backend/migrations/008_site_settings.sql para editar estos ajustes."; return; }
    const settings = Object.fromEntries(data.map((row) => [row.key, row.value]));
    const announcement = settings.announcement || {};
    $("announcementForm").elements.enabled.checked = announcement.enabled === true;
    $("announcementForm").elements.text.value = announcement.text || "";
    $("announcementForm").elements.link.value = announcement.link || "";
    const holiday = settings.holiday_mode;
    $("holidayForm").elements.enabled.checked = typeof holiday === "boolean" ? holiday : holiday?.enabled !== false;
  }

  $("announcementForm").addEventListener("submit", async (event) => {
    event.preventDefault(); const form = event.currentTarget; const value = { enabled: form.elements.enabled.checked, text: form.elements.text.value.trim(), link: form.elements.link.value.trim() };
    const { error } = await sb.from("site_settings").upsert({ key: "announcement", value }, { onConflict: "key" });
    $("announcementMsg").textContent = error ? "No se guardó el anuncio." : "Anuncio guardado.";
  });
  $("holidayForm").addEventListener("submit", async (event) => {
    event.preventDefault(); const value = event.currentTarget.elements.enabled.checked;
    const { error } = await sb.from("site_settings").upsert({ key: "holiday_mode", value }, { onConflict: "key" });
    $("holidayMsg").textContent = error ? "No se guardó el modo." : "Modo guardado.";
  });

  $("orderSearch").addEventListener("input", renderOrders);
  $("importProducts").addEventListener("click", async () => {
    if (typeof window.importConfiguredProducts !== "function") return;
    const result = await window.importConfiguredProducts(sb, CONFIG);
    status.textContent = result.ok ? `Se copiaron ${result.count} productos faltantes. Los existentes no cambiaron.` : `No se pudo importar: ${result.error}`;
    if (result.ok) await loadProducts();
  });

  // ----- Reseñas pendientes -----
  async function loadPending() {
    const { data, error } = await sb.from("reviews").select("*").eq("status", "pending").order("created_at");
    const box = $("pending");
    box.replaceChildren();
    $("pendCount").textContent = error || !data ? "" : `(${data.length})`;
    if (error || !data) return;
    if (!data.length) {
      const p = document.createElement("p");
      p.className = "adm-empty";
      p.textContent = "No hay reseñas por revisar.";
      box.append(p);
      return;
    }
    data.forEach((r) => {
      const card = document.createElement("article");
      card.className = "adm-card";
      const head = document.createElement("div");
      head.className = "adm-card-head";
      head.innerHTML = "<strong></strong><span></span>";
      head.querySelector("strong").textContent = r.name;
      head.querySelector("span").textContent = `${stars(r.rating)} · ${dateFmt.format(new Date(r.created_at))}`;
      const body = document.createElement("p");
      body.textContent = r.body;
      card.append(head, body);
      if (r.photo_path) {
        const img = document.createElement("img");
        img.loading = "lazy";
        img.alt = "Foto de " + r.name;
        img.src = sb.storage.from("reviews").getPublicUrl(r.photo_path).data.publicUrl;
        card.append(img);
      }
      const row = document.createElement("div");
      row.className = "adm-row";
      row.append(
        btn("Aprobar y publicar", "btn primary", () => setStatus(r.id, "approved")),
        btn("Rechazar", "btn ghost", () => setStatus(r.id, "rejected")),
      );
      card.append(row);
      box.append(card);
    });
  }

  async function setStatus(id, status) {
    const { error } = await sb.from("reviews").update({ status }).eq("id", id);
    if (error) alert("No se pudo guardar. Revisa tu sesión e intenta de nuevo.");
    loadPending();
  }

  // ----- Chats -----
  async function loadChats() {
    const { data, error } = await sb.from("chats").select("id, created_at").order("created_at", { ascending: false }).limit(50);
    if (error || !data) return;
    const list = $("chatList");
    list.replaceChildren();
    if (!data.length) {
      const li = document.createElement("li");
      li.className = "adm-empty";
      li.textContent = "Aún no hay chats.";
      list.append(li);
    }
    data.forEach((c) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chat-item" + (c.id === currentChat ? " on" : "");
      b.textContent = "Visitante · " + dateFmt.format(new Date(c.created_at));
      b.addEventListener("click", () => openChat(c.id));
      li.append(b);
      list.append(li);
    });
  }

  async function openChat(id) {
    currentChat = id;
    $("replyForm").hidden = false;
    const { data, error } = await sb
      .from("chat_messages")
      .select("body, from_admin, created_at")
      .eq("chat_id", id)
      .order("created_at")
      .limit(300);
    const msgs = $("msgs");
    msgs.replaceChildren();
    if (error || !data) return;
    data.forEach((m) => {
      const d = document.createElement("div");
      d.className = "chat-bubble " + (m.from_admin ? "out" : "in");
      d.textContent = m.body;
      const t = document.createElement("small");
      t.textContent = dateFmt.format(new Date(m.created_at));
      d.append(t);
      msgs.append(d);
    });
    msgs.scrollTop = msgs.scrollHeight;
    loadChats();
  }

  $("replyForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = $("replyText").value.trim();
    if (!text || !currentChat) return;
    const { error } = await sb.from("chat_messages").insert({ chat_id: currentChat, from_admin: true, body: text });
    if (error) { alert("No se pudo enviar la respuesta."); return; }
    $("replyText").value = "";
    openChat(currentChat);
  });

  start();
})();
