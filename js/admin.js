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
    await Promise.all([loadSummary(), loadOrders(), loadProducts(), loadPending(), loadChats()]);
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
    const [last7, last30, views] = await Promise.all([
      sb.from("events").select("id", { count: "exact", head: true }).gte("created_at", since7),
      sb.from("events").select("id", { count: "exact", head: true }).gte("created_at", since30),
      sb.from("events").select("product_id").eq("type", "product_view").gte("created_at", since30).not("product_id", "is", null).limit(10000),
    ]);
    $("events7").textContent = last7.error ? "No disponible" : String(last7.count ?? 0);
    $("events30").textContent = last30.error ? "No disponible" : String(last30.count ?? 0);
    const counts = new Map();
    (views.data || []).forEach((event) => counts.set(event.product_id, (counts.get(event.product_id) || 0) + 1));
    const ids = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id]) => id);
    const namesQuery = ids.length ? await sb.from("products").select("id,name").in("id", ids) : { data: [] };
    const names = new Map((namesQuery.data || []).map((p) => [p.id, p.name]));
    const top = $("topProducts");
    top.replaceChildren();
    if (!ids.length) {
      const li = document.createElement("li"); li.className = "adm-empty"; li.textContent = views.error ? "No se pudieron leer los eventos. Ejecuta las migraciones de productos y eventos." : "Todavía no hay vistas de productos registradas."; top.append(li);
      return;
    }
    ids.forEach((id) => {
      const li = document.createElement("li");
      li.textContent = `${names.get(id) || id} · ${counts.get(id)} vistas`;
      top.append(li);
    });
  }

  async function loadOrders() {
    const { data, error } = await sb.from("orders").select("id,created_at,customer_name,items,total,status,warranty_until,notes").order("created_at", { ascending: false }).limit(500);
    const list = $("ordersList");
    list.replaceChildren();
    if (error || !data) {
      $("monthTotal").textContent = "Total del mes: —";
      const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No se pudieron cargar los pedidos. Ejecuta backend/migrations/002_orders.sql en Supabase."; list.append(p); return;
    }
    ordersCache = data;
    updateMonthTotal();
    renderOrders();
  }

  function updateMonthTotal() {
    const now = new Date();
    const total = ordersCache.filter((o) => {
      const d = new Date(o.created_at);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && o.status !== "cancelado";
    }).reduce((sum, o) => sum + Number(o.total || 0), 0);
    $("monthTotal").textContent = `Total del mes: ${money(total)}`;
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
    const { data, error } = await sb.from("products").select("id,name,tag,price,available,desc,offer_until,sort").order("sort", { ascending: true });
    const list = $("productsList"); list.replaceChildren();
    if (error || !data) {
      const p = document.createElement("p"); p.className = "adm-empty"; p.textContent = "No se pudo cargar el catálogo. Ejecuta backend/migrations/003_products_events.sql en Supabase."; list.append(p); return;
    }
    data.forEach((product) => {
      const card = document.createElement("article"); card.className = "adm-card product-edit-card";
      const heading = document.createElement("h3"); heading.textContent = product.name; card.append(heading);
      const priceLabel = document.createElement("label"); priceLabel.textContent = "Precio (MXN)";
      const price = document.createElement("input"); price.type = "number"; price.min = "0"; price.step = "1"; price.value = product.price; priceLabel.append(price);
      const availableLabel = document.createElement("label"); availableLabel.className = "adm-check";
      const available = document.createElement("input"); available.type = "checkbox"; available.checked = product.available;
      availableLabel.append(available, document.createTextNode("Disponible"));
      const descLabel = document.createElement("label"); descLabel.textContent = "Descripción";
      const desc = document.createElement("textarea"); desc.rows = 3; desc.value = product.desc || ""; descLabel.append(desc);
      const offerLabel = document.createElement("label"); offerLabel.textContent = "Oferta hasta";
      const offer = document.createElement("input"); offer.type = "date"; offer.value = product.offer_until || ""; offerLabel.append(offer);
      const message = document.createElement("small"); message.className = "adm-save-msg";
      const save = btn("Guardar cambios", "btn primary", async () => {
        if (!Number.isFinite(Number(price.value)) || Number(price.value) < 0) { message.textContent = "Escribe un precio válido."; return; }
        save.disabled = true; message.textContent = "Guardando…";
        const { error: saveError } = await sb.from("products").update({ price: Number(price.value), available: available.checked, desc: desc.value.trim(), offer_until: offer.value || null }).eq("id", product.id);
        save.disabled = false; message.textContent = saveError ? "No se guardó. Revisa los permisos." : "Cambios guardados.";
      });
      card.append(priceLabel, availableLabel, descLabel, offerLabel, save, message); list.append(card);
    });
  }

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
