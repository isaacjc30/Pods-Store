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
  const dateFmt = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);
  let currentChat = null;
  let timer = null;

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
    loadPending();
    loadChats();
    timer = setInterval(() => { if (!document.hidden) { loadChats(); if (currentChat) openChat(currentChat); } }, 8000);
  }

  // ----- Pestañas -----
  document.querySelectorAll(".adm-tabs button").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".adm-tabs button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      $("tab-reviews").hidden = b.dataset.tab !== "reviews";
      $("tab-chats").hidden = b.dataset.tab !== "chats";
    });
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
