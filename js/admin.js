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
  let onboardingState = {};
  const logAdminError = (action, error) => { if (error && (!Array.isArray(error) || error.length)) console.error(`Panel: ${action}`, error); };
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

  function addFirstStep(list, label, complete, action, actionLabel, disabled = false) {
    const item = document.createElement("li");
    const text = document.createElement("span");
    text.textContent = label;
    const state = document.createElement("strong");
    state.textContent = complete ? "Hecho" : "Pendiente";
    state.className = complete ? "first-step-done" : "first-step-pending";
    item.append(text, state);
    if (!complete && action) {
      const confirm = btn(actionLabel, "btn ghost", action);
      confirm.disabled = disabled;
      item.append(confirm);
    }
    list.append(item);
    return complete;
  }

  async function saveFirstStepConfirmation(key, snapshot) {
    onboardingState = { ...onboardingState, [key]: snapshot };
    const { error } = await sb.from("site_settings").upsert({ key: "onboarding", value: onboardingState }, { onConflict: "key" });
    if (error) {
      onboardingState[key] = false;
      logAdminError("no se pudo guardar la confirmación de primeros pasos", error);
      alert("No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.");
      await loadFirstSteps();
      return;
    }
    await loadFirstSteps();
  }

  async function loadFirstSteps() {
    const box = $("firstSteps");
    const list = $("firstStepsList");
    if (!box || !list) return;
    const [productsResult, reviewsResult, messagesResult, settingsResult] = await Promise.all([
      sb.from("products").select("id,price,stock").order("id").limit(1000),
      sb.from("reviews").select("id", { count: "exact", head: true }).eq("status", "pending"),
      sb.from("chat_messages").select("id,chat_id,from_admin,created_at").order("created_at", { ascending: false }).limit(10000),
      sb.from("site_settings").select("key,value").in("key", ["onboarding", "announcement"]),
    ]);
    logAdminError("no se pudieron comprobar los primeros pasos", [productsResult.error, reviewsResult.error, messagesResult.error, settingsResult.error].filter(Boolean));
    const settings = settingsResult.data || [];
    const onboarding = settings.find((row) => row.key === "onboarding")?.value;
    onboardingState = onboarding && typeof onboarding === "object" ? onboarding : {};
    const announcement = settings.find((row) => row.key === "announcement")?.value;
    const products = productsResult.data || [];
    const stockReady = !productsResult.error && products.length > 0 && products.every((product) => product.stock != null && Number.isInteger(Number(product.stock)) && Number(product.stock) >= 0);
    const pricesReady = !productsResult.error && products.length > 0 && products.every((product) => Number.isFinite(Number(product.price)) && Number(product.price) > 0);
    const stockSnapshot = JSON.stringify(products.map((product) => [product.id, product.stock]));
    const priceSnapshot = JSON.stringify(products.map((product) => [product.id, product.price]));
    const reviewsReady = !reviewsResult.error && reviewsResult.count === 0;
    const latestByChat = new Map();
    if (!messagesResult.error) (messagesResult.data || []).forEach((message) => {
      if (!latestByChat.has(message.chat_id)) latestByChat.set(message.chat_id, message);
    });
    const chatsReady = !messagesResult.error && [...latestByChat.values()].every((message) => message.from_admin === true);
    const announcementReady = !settingsResult.error && announcement && typeof announcement.enabled === "boolean"
      && (announcement.enabled === false || String(announcement.text || "").trim().length > 0);

    list.replaceChildren();
    const done = [];
    done.push(addFirstStep(list, "Cargar y confirmar las existencias reales de todos los productos", stockReady && onboardingState.stock_confirmed === stockSnapshot,
      () => saveFirstStepConfirmation("stock_confirmed", stockSnapshot), "Confirmar existencias", !stockReady));
    done.push(addFirstStep(list, "Revisar los precios de todos los productos", pricesReady && onboardingState.prices_confirmed === priceSnapshot,
      () => saveFirstStepConfirmation("prices_confirmed", priceSnapshot), "Confirmar precios", !pricesReady));
    done.push(addFirstStep(list, "Aprobar o rechazar las reseñas pendientes", reviewsReady));
    done.push(addFirstStep(list, "Responder los chats que esperan respuesta", chatsReady));
    done.push(addFirstStep(list, "Configurar el anuncio del sitio", Boolean(announcementReady)));
    if ([productsResult.error, reviewsResult.error, messagesResult.error, settingsResult.error].some(Boolean)) {
      const note = document.createElement("li");
      note.className = "first-step-note";
      note.textContent = "No se pudieron comprobar todas las tareas. Revisa tu conexión y vuelve a abrir el panel.";
      list.append(note);
    }
    box.hidden = done.every(Boolean);
  }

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
    await Promise.all([loadSummary(), loadOrders(), loadProducts(), loadPending(), loadChats(), loadBundles(), loadQuotes(), loadQuickReplies(), loadCoupons(), loadSettings(), loadFirstSteps()]);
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
      const li = document.createElement("li"); li.className = "adm-empty"; li.textContent = views.error ? "No se pudieron leer las visitas. Revisa tu conexión y vuelve a intentarlo." : "Aún no hay visitas de productos registradas."; top.append(li);
      logAdminError("no se pudieron leer las visitas de productos", views.error);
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
      logAdminError("no se pudieron cargar los pedidos", error);
      $("monthTotal").textContent = "Total del mes: —";
      const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No se pudieron cargar los pedidos. Revisa tu conexión y vuelve a intentarlo."; list.append(p); return;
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
      const empty = document.createElement("p"); empty.className = "adm-empty"; empty.textContent = query ? "No encontramos pedidos con esa búsqueda." : "Aún no hay pedidos. Aparecerán cuando un cliente confirme su compra por WhatsApp."; list.append(empty); return;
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
    if (error) { logAdminError("no se pudo actualizar el pedido", error); alert("No se pudo actualizar el pedido. Revisa tu conexión e inténtalo de nuevo."); return; }
    await loadOrders();
  }

  async function loadProducts() {
    const { data, error } = await sb.from("products").select("id,name,tag,price,available,stock,desc,offer_until,sort").order("sort", { ascending: true });
    const list = $("productsList"); list.replaceChildren();
    if (error || !data) {
      logAdminError("no se pudo cargar el catálogo", error);
      const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No se pudo cargar el catálogo. Revisa tu conexión y vuelve a intentarlo."; list.append(p); return;
    }
    if (!data.length) { const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "Aún no hay productos. Copia los productos de la tienda desde el botón de arriba."; list.append(p); return; }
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
        save.disabled = false;
        if (saveError) {
          logAdminError("no se pudo guardar el producto", saveError);
          message.textContent = "No se guardó. Revisa tu conexión e inténtalo de nuevo.";
        } else {
          message.textContent = "Cambios guardados.";
          await loadFirstSteps();
        }
      });
      card.append(priceLabel, stockLabel, availableLabel, descLabel, offerLabel, save, message); list.append(card);
    });
  }

  async function loadBundles() {
    const { data, error } = await sb.from("bundles").select("id,name,product_ids,price,image,available,sort").order("sort", { ascending: true });
    const list = $("bundlesList"); list.replaceChildren();
    if (error || !data) { logAdminError("no se pudieron cargar los paquetes", error); const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No se pudieron cargar los paquetes. Revisa tu conexión y vuelve a intentarlo."; list.append(p); return; }
    if (!data.length) { const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "Aún no hay paquetes. Crea uno con productos existentes."; list.append(p); }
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
        if (saveError) logAdminError("no se pudo guardar el paquete", saveError);
        message.textContent = saveError ? "No se guardó. Revisa los productos y vuelve a intentarlo." : "Cambios guardados.";
        if (!saveError) await loadBundles();
      });
      const remove = btn("Eliminar", "btn ghost", async () => {
        if (!confirm(`¿Eliminar el paquete ${bundle.name}?`)) return;
        const { error: deleteError } = await sb.from("bundles").delete().eq("id", bundle.id);
        if (deleteError) { logAdminError("no se pudo eliminar el paquete", deleteError); message.textContent = "No se pudo eliminar. Revisa tu conexión e inténtalo de nuevo."; } else await loadBundles();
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
    if (error) logAdminError("no se pudo guardar el paquete", error);
    message.textContent = error ? "No se pudo guardar. Revisa los productos y vuelve a intentarlo." : "Paquete guardado.";
    if (!error) { form.reset(); await loadBundles(); }
  });

  async function loadQuotes() {
    const { data, error } = await sb.from("quotes").select("id,created_at,name,company,whatsapp,city,product_id,approximate_quantity,comments,status").order("created_at", { ascending: false }).limit(500);
    const list = $("quotesList"); list.replaceChildren();
    if (error || !data) { logAdminError("no se pudieron cargar las cotizaciones", error); const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No se pudieron cargar las cotizaciones. Revisa tu conexión y vuelve a intentarlo."; list.append(p); return; }
    if (!data.length) { const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "Aún no hay cotizaciones. Aparecerán cuando alguien envíe el formulario de mayoreo."; list.append(p); return; }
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
      state.addEventListener("change", async () => { const { error: updateError } = await sb.from("quotes").update({ status: state.value }).eq("id", quote.id); if (updateError) { logAdminError("no se pudo actualizar la cotización", updateError); alert("No se pudo actualizar. Revisa tu conexión e inténtalo de nuevo."); } });
      card.append(state); list.append(card);
    });
  }

  async function loadQuickReplies() {
    const { data, error } = await sb.from("quick_replies").select("id,title,body,sort").order("sort", { ascending: true });
    const list = $("quickRepliesList"); list.replaceChildren();
    if (error || !data) { logAdminError("no se pudieron cargar las respuestas rápidas", error); const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No se pudieron cargar las respuestas. Revisa tu conexión y vuelve a intentarlo."; list.append(p); return; }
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
        if (updateError) logAdminError("no se pudo guardar una respuesta rápida", updateError);
        message.textContent = updateError ? "No se guardó. Revisa tu conexión e inténtalo de nuevo." : "Plantilla guardada.";
        if (!updateError) await loadQuickReplies();
      });
      card.append(heading, title, body, sort, insert, save, message); list.append(card);
    });
    if (!data.length) { const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "Aún no hay plantillas. Aparecerán aquí cuando guardes una respuesta."; list.append(p); }
  }

  $("addQuickReply").addEventListener("click", async () => {
    const title = prompt("Título de la nueva plantilla:");
    if (!title?.trim()) return;
    const id = title.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
    if (!id) return;
    const { error } = await sb.from("quick_replies").insert({ id, title: title.trim(), body: "", sort: 99 });
    if (error) { logAdminError("no se pudo crear la respuesta rápida", error); alert("No se pudo crear. Revisa si el título ya existe e inténtalo de nuevo."); } else await loadQuickReplies();
  });

  async function loadCoupons() {
    const { data, error } = await sb.from("coupons").select("code,type,value,valid_from,valid_until,max_uses,uses").order("code");
    const list = $("couponsList"); list.replaceChildren();
    if (error || !data) { logAdminError("no se pudieron cargar los cupones", error); const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No se pudieron cargar los cupones. Revisa tu conexión y vuelve a intentarlo."; list.append(p); return; }
    if (!data.length) { const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "Aún no hay cupones. Crea uno en el formulario para que pueda usarse en el carrito."; list.append(p); }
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
      const remove = btn("Eliminar", "btn ghost", async () => { if (!confirm(`¿Eliminar el cupón ${coupon.code}?`)) return; const { error: deleteError } = await sb.from("coupons").delete().eq("code", coupon.code); if (deleteError) { logAdminError("no se pudo eliminar el cupón", deleteError); alert("No se pudo eliminar. Revisa tu conexión e inténtalo de nuevo."); } else await loadCoupons(); });
      card.append(title, detail, edit, remove); list.append(card);
    });
  }

  $("couponForm").addEventListener("submit", async (event) => {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); const message = $("couponMsg");
    const code = String(data.get("code") || "").trim().toUpperCase(); const type = String(data.get("type")); const value = Number(data.get("value"));
    if (!code || !Number.isFinite(value) || value <= 0 || (type === "percent" && value > 100)) { message.textContent = "Revisa el código y el valor del cupón."; return; }
    if (data.get("valid_from") && data.get("valid_until") && data.get("valid_until") < data.get("valid_from")) { message.textContent = "La fecha final debe ser igual o posterior a la inicial."; return; }
    const { error } = await sb.from("coupons").upsert({ code, type, value, valid_from: data.get("valid_from") || null, valid_until: data.get("valid_until") || null, max_uses: data.get("max_uses") ? Number(data.get("max_uses")) : null }, { onConflict: "code" });
    if (error) logAdminError("no se pudo guardar el cupón", error);
    message.textContent = error ? "No se pudo guardar el cupón. Revisa los datos e inténtalo de nuevo." : "Cupón guardado."; if (!error) await loadCoupons();
  });

  async function loadSettings() {
    const { data, error } = await sb.from("site_settings").select("key,value");
    if (error || !data) { logAdminError("no se pudieron cargar los ajustes", error); $("announcementMsg").textContent = "No se pudieron cargar los ajustes. Revisa tu conexión y vuelve a intentarlo."; return; }
    const settings = Object.fromEntries(data.map((row) => [row.key, row.value]));
    const announcement = settings.announcement || {};
    $("announcementEmpty").hidden = Object.hasOwn(settings, "announcement");
    $("announcementForm").elements.enabled.checked = announcement.enabled === true;
    $("announcementForm").elements.text.value = announcement.text || "";
    $("announcementForm").elements.link.value = announcement.link || "";
    const holiday = settings.holiday_mode;
    const holidayEnabled = typeof holiday === "boolean" ? holiday : holiday?.enabled !== false;
    $("holidayForm").elements.enabled.checked = holidayEnabled;
    window.setHolidayBannerEnabled?.(holidayEnabled);
  }

  $("announcementForm").addEventListener("submit", async (event) => {
    event.preventDefault(); const form = event.currentTarget; const value = { enabled: form.elements.enabled.checked, text: form.elements.text.value.trim(), link: form.elements.link.value.trim() };
    const { error } = await sb.from("site_settings").upsert({ key: "announcement", value }, { onConflict: "key" });
    if (error) logAdminError("no se pudo guardar el anuncio", error);
    $("announcementMsg").textContent = error ? "No se guardó el anuncio. Revisa tu conexión e inténtalo de nuevo." : "Anuncio guardado.";
    if (!error) { $("announcementEmpty").hidden = true; await loadFirstSteps(); }
  });
  $("holidayForm").addEventListener("submit", async (event) => {
    event.preventDefault(); const value = event.currentTarget.elements.enabled.checked;
    const { error } = await sb.from("site_settings").upsert({ key: "holiday_mode", value }, { onConflict: "key" });
    if (error) logAdminError("no se pudo guardar el modo navideño", error);
    $("holidayMsg").textContent = error ? "No se guardó el modo. Revisa tu conexión e inténtalo de nuevo." : "Modo guardado.";
    if (!error) window.setHolidayBannerEnabled?.(value);
  });

  $("orderSearch").addEventListener("input", renderOrders);
  $("importProducts").addEventListener("click", async () => {
    if (typeof window.importConfiguredProducts !== "function") return;
    const result = await window.importConfiguredProducts(sb, CONFIG);
    if (!result.ok) logAdminError("no se pudieron copiar los productos faltantes", result.error);
    status.textContent = result.ok ? `Se copiaron ${result.count} productos faltantes. Los existentes no cambiaron.` : "No se pudieron copiar los productos. Revisa tu conexión e inténtalo de nuevo.";
    if (result.ok) { await loadProducts(); await loadFirstSteps(); }
  });

  // ----- Reseñas pendientes -----
  async function loadPending() {
    const { data, error } = await sb.from("reviews").select("*").eq("status", "pending").order("created_at");
    const box = $("pending");
    box.replaceChildren();
    $("pendCount").textContent = error || !data ? "" : `(${data.length})`;
    if (error || !data) {
      logAdminError("no se pudieron cargar las reseñas", error);
      const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No se pudieron cargar las reseñas. Revisa tu conexión y vuelve a intentarlo."; box.append(p); return;
    }
    if (!data.length) {
      const p = document.createElement("p");
      p.className = "adm-empty";
      p.textContent = "Aún no hay reseñas por revisar. Aparecerán cuando un cliente envíe una.";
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
    if (error) { logAdminError("no se pudo actualizar una reseña", error); alert("No se pudo guardar. Revisa tu conexión e inténtalo de nuevo."); }
    await loadPending();
    await loadFirstSteps();
  }

  // ----- Chats -----
  async function loadChats() {
    const { data, error } = await sb.from("chats").select("id, created_at").order("created_at", { ascending: false }).limit(50);
    const list = $("chatList");
    list.replaceChildren();
    if (error || !data) {
      logAdminError("no se pudieron cargar los chats", error);
      const li = document.createElement("li"); li.className = "adm-empty"; li.textContent = "No se pudieron cargar los chats. Revisa tu conexión y vuelve a intentarlo."; list.append(li); return;
    }
    if (!data.length) {
      const li = document.createElement("li");
      li.className = "adm-empty";
      li.textContent = "Aún no hay chats. Aparecerán cuando un visitante escriba desde el chat de la web.";
      list.append(li);
      const emptyThread = document.createElement("p");
      emptyThread.className = "adm-empty";
      emptyThread.textContent = "Aún no hay conversaciones para mostrar.";
      $("msgs").replaceChildren(emptyThread);
    } else if (!currentChat) {
      const prompt = document.createElement("p");
      prompt.className = "adm-empty";
      prompt.textContent = "Elige una conversación para ver los mensajes.";
      $("msgs").replaceChildren(prompt);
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
    if (error || !data) {
      logAdminError("no se pudo cargar la conversación", error);
      const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No se pudo cargar esta conversación. Revisa tu conexión y vuelve a intentarlo."; msgs.append(p); return;
    }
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
    if (error) { logAdminError("no se pudo enviar la respuesta", error); alert("No se pudo enviar. Revisa tu conexión e inténtalo de nuevo."); return; }
    $("replyText").value = "";
    openChat(currentChat);
    loadFirstSteps();
  });

  start();
})();
