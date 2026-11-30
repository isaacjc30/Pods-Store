// ===== Backend opcional (Supabase) =====
// Reseñas (solo se publican cuando las apruebas) y chat con el equipo.
// Si la configuración en config.js sigue en REEMPLAZAR, este módulo queda apagado
// y la web funciona igual con reseñas fijas y chat de respuestas automáticas.
window.PSB = (function () {
  const cfg = (typeof CONFIG !== "undefined" && CONFIG.backend) || {};
  const configured = Boolean(cfg.url && cfg.anonKey) && !/REEMPLAZAR/.test(cfg.url + cfg.anonKey);
  const ready = configured && typeof supabase !== "undefined";

  // Identificador anónimo del visitante: solo sirve para su propio chat.
  const chatId = (() => {
    try {
      let id = localStorage.getItem("ps-chat-id");
      if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem("ps-chat-id", id);
      }
      return id;
    } catch (e) {
      return crypto.randomUUID();
    }
  })();

  const client = ready
    ? supabase.createClient(cfg.url, cfg.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { "x-chat-id": chatId } },
      })
    : null;

  const photoUrl = (path) => (client && path ? client.storage.from("reviews").getPublicUrl(path).data.publicUrl : "");

  async function approvedReviews() {
    if (!client) return [];
    const { data, error } = await client
      .from("reviews")
      .select("id, name, rating, body, photo_path, created_at")
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(60);
    return error ? [] : data;
  }

  // Envía una reseña como pendiente. La foto es opcional.
  async function submitReview({ name, rating, body, file }) {
    if (!client) return { ok: false, error: "no-config" };
    let photo_path = null;
    if (file) {
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      photo_path = `${crypto.randomUUID()}.${ext}`;
      const up = await client.storage.from("reviews").upload(photo_path, file, { contentType: file.type });
      if (up.error) return { ok: false, error: "photo" };
    }
    const { error } = await client.from("reviews").insert({ name, rating, body, photo_path });
    return error ? { ok: false, error: "insert" } : { ok: true };
  }

  // Crea el chat del visitante la primera vez (si ya existe, no pasa nada).
  async function ensureChat() {
    if (!client) return;
    const { error } = await client.from("chats").insert({ id: chatId });
    if (error && error.code !== "23505") console.warn("chat:", error.message);
  }

  async function sendChat(text) {
    if (!client) return null;
    await ensureChat();
    const { data, error } = await client
      .from("chat_messages")
      .insert({ chat_id: chatId, body: text })
      .select("id")
      .single();
    return error ? null : data.id;
  }

  async function fetchChat() {
    if (!client) return [];
    const { data, error } = await client
      .from("chat_messages")
      .select("id, body, from_admin, created_at")
      .eq("chat_id", chatId)
      .order("created_at", { ascending: true })
      .limit(200);
    return error ? [] : data;
  }

  return { ready, photoUrl, approvedReviews, submitReview, sendChat, fetchChat };
})();
