// Backend opcional de Supabase. Si no hay conexión o faltan tablas, la tienda conserva CONFIG.
window.PSB = (function () {
  const cfg = (typeof CONFIG !== "undefined" && CONFIG.backend) || {};
  const configured = Boolean(cfg.url && cfg.anonKey) && !/REEMPLAZAR/.test(cfg.url + cfg.anonKey);
  const ready = configured && typeof supabase !== "undefined";

  const chatId = (() => {
    try {
      let id = localStorage.getItem("ps-chat-id");
      if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem("ps-chat-id", id);
      }
      return id;
    } catch (_) {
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
    try {
      const { data, error } = await client.from("reviews").select("id, name, rating, body, photo_path, created_at")
        .eq("status", "approved").order("created_at", { ascending: false }).limit(60);
      return error ? [] : data;
    } catch (_) { return []; }
  }

  async function submitReview({ name, rating, body, file, turnstileToken }) {
    if (!client) return { ok: false, error: "no-config" };
    let photo_path = null;
    try {
      if (file) {
        const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
        photo_path = `${crypto.randomUUID()}.${ext}`;
        const up = await client.storage.from("reviews").upload(photo_path, file, { contentType: file.type });
        if (up.error) return { ok: false, error: "photo" };
      }
      const { data, error } = await client.functions.invoke("notify", {
        body: { action: "submit_review", review: { name, rating, body, photo_path }, turnstileToken: turnstileToken || null },
      });
      return error || !data?.ok ? { ok: false, error: "insert" } : { ok: true };
    } catch (_) { return { ok: false, error: "insert" }; }
  }

  async function fetchProducts() {
    if (!client) return null;
    try {
      const { data, error } = await client.from("products")
        .select("id, name, tag, price, reference_price, reference_verified, desc, images, available, offer_until, sort, bestseller, newest, stock")
        .order("sort", { ascending: true });
      if (error || !data?.length) return null;
      return data.map((p) => ({
        id: p.id, name: p.name, tag: p.tag || "", price: Number(p.price),
        referencePrice: p.reference_price == null ? null : Number(p.reference_price),
        referenceVerified: p.reference_verified === true, desc: p.desc || "",
        images: Array.isArray(p.images) ? p.images : [], available: p.available !== false, stock: Number(p.stock),
        offerUntil: p.offer_until || null, sort: Number(p.sort) || 0,
        bestseller: p.bestseller === true, newest: p.newest === true,
      })).filter((p) => p.id && Number.isFinite(p.price));
    } catch (_) { return null; }
  }

  async function fetchBundles() {
    if (!client) return null;
    try {
      const { data, error } = await client.from("bundles").select("id,name,product_ids,price,image,available,sort").order("sort", { ascending: true });
      if (error) return null;
      return (data || []).map((bundle) => ({
        id: bundle.id, name: bundle.name, product_ids: Array.isArray(bundle.product_ids) ? bundle.product_ids : [],
        price: Number(bundle.price), image: bundle.image || "", available: bundle.available !== false, sort: Number(bundle.sort) || 0,
      })).filter((bundle) => bundle.id && Number.isFinite(bundle.price));
    } catch (_) { return null; }
  }

  async function createOrder(order) {
    if (!client) return { ok: false };
    try {
      const { data, error } = await client.rpc("create_order_with_stock", {
        p_customer_name: order.customer_name || null,
        p_items: order.items,
        p_total: order.total,
        p_notes: order.notes || null,
        p_coupon_code: order.coupon_code || null,
      });
      return error ? { ok: false, error: error.message } : { ok: true, id: data };
    } catch (error) { return { ok: false, error: error.message }; }
  }

  async function submitQuote(quote) {
    if (!client) return { ok: false };
    try {
      const { error } = await client.from("quotes").insert({ ...quote, status: "nueva" });
      return error ? { ok: false } : { ok: true };
    } catch (_) { return { ok: false }; }
  }

  async function quoteCoupon(code, subtotal) {
    if (!client) return { valid: false };
    try {
      const { data, error } = await client.rpc("quote_coupon", { p_code: code, p_subtotal: subtotal });
      return error || !data ? { valid: false } : data;
    } catch (_) { return { valid: false }; }
  }

  async function siteSettings() {
    if (!client) return null;
    try {
      const { data, error } = await client.from("site_settings").select("key,value");
      if (error) return null;
      return Object.fromEntries((data || []).map((row) => [row.key, row.value]));
    } catch (_) { return null; }
  }

  async function trackOrder(id) {
    if (!client) return null;
    try {
      const { data, error } = await client.rpc("track_order", { p_order_id: id });
      return error ? null : Array.isArray(data) ? data[0] || null : data || null;
    } catch (_) { return null; }
  }

  async function trackEvent(type, productId = null, path = location.pathname) {
    if (!client) return;
    try { await client.from("events").insert({ type, product_id: productId, path }); } catch (_) {}
  }

  async function ensureChat() {
    if (!client) return;
    const { error } = await client.from("chats").insert({ id: chatId });
    if (error && error.code !== "23505") console.warn("chat:", error.message);
  }

  async function sendChat(text) {
    if (!client) return null;
    try {
      await ensureChat();
      const { data, error } = await client.from("chat_messages").insert({ chat_id: chatId, body: text }).select("id").single();
      return error ? null : data.id;
    } catch (_) { return null; }
  }

  async function fetchChat() {
    if (!client) return [];
    try {
      const { data, error } = await client.from("chat_messages").select("id, body, from_admin, created_at")
        .eq("chat_id", chatId).order("created_at", { ascending: true }).limit(200);
      return error ? [] : data;
    } catch (_) { return []; }
  }

  return { ready, photoUrl, approvedReviews, submitReview, fetchProducts, fetchBundles, createOrder, submitQuote, quoteCoupon, siteSettings, trackOrder, trackEvent, sendChat, fetchChat };
})();
