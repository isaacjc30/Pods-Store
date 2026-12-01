import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-notify-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

async function verifyTurnstile(token: string, secret: string, remoteip?: string | null) {
  const body = new URLSearchParams({ secret, response: token });
  if (remoteip) body.set("remoteip", remoteip);
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
  if (!response.ok) return false;
  const result = await response.json();
  return result.success === true;
}

async function sendNotice(message: string) {
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const resendTo = Deno.env.get("RESEND_TO_EMAIL");
  const resendFrom = Deno.env.get("RESEND_FROM");
  if (resendKey && resendTo && resendFrom) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: resendFrom, to: [resendTo], subject: "Aviso de Pods Store MX", text: message }),
    });
    if (!response.ok) console.error("No se pudo enviar el aviso por correo.");
    return;
  }

  const telegramToken = Deno.env.get("TELEGRAM_BOT_TOKEN");
  const telegramChat = Deno.env.get("TELEGRAM_CHAT_ID");
  if (telegramToken && telegramChat) {
    const response = await fetch(`https://api.telegram.org/bot${telegramToken}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: telegramChat, text: message }),
    });
    if (!response.ok) console.error("No se pudo enviar el aviso por Telegram.");
  }
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ ok: false }, 405);

  const expectedWebhookSecret = Deno.env.get("NOTIFY_WEBHOOK_SECRET");
  const authHeader = request.headers.get("authorization") || "";
  const webhookAuthorized = Boolean(expectedWebhookSecret) && (
    request.headers.get("x-notify-secret") === expectedWebhookSecret || authHeader === `Bearer ${expectedWebhookSecret}`
  );
  const action = request.headers.get("x-notify-secret") || webhookAuthorized ? "db_webhook" : "submit_review";
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return json({ ok: false, error: "Falta configurar Supabase en la función." }, 500);

  if (action === "db_webhook") {
    const customHeader = request.headers.get("x-notify-secret");
    if (!webhookAuthorized && (!expectedWebhookSecret || customHeader !== expectedWebhookSecret)) return json({ ok: false }, 401);
    const payload = await request.json();
    const table = payload.table;
    const row = payload.record || {};
    let notice = "";
    if (payload.type === "INSERT" && table === "reviews" && row.status === "pending") notice = "Hay una reseña pendiente de revisión en el panel.";
    if (payload.type === "INSERT" && table === "chat_messages" && row.from_admin === false) notice = "Hay un mensaje nuevo de visitante en el chat del panel.";
    if (notice) await sendNotice(notice);
    return json({ ok: true });
  }

  const auth = request.headers.get("authorization") || "";
  if (auth !== `Bearer ${anonKey}`) return json({ ok: false }, 401);
  const { review, turnstileToken } = await request.json();
  if (!review || typeof review.name !== "string" || typeof review.body !== "string" ||
      review.name.trim().length < 2 || review.name.trim().length > 40 ||
      review.body.trim().length < 10 || review.body.trim().length > 600 ||
      !Number.isInteger(review.rating) || review.rating < 1 || review.rating > 5) {
    return json({ ok: false, error: "La reseña no cumple los requisitos." }, 400);
  }

  const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY");
  if (turnstileToken && !turnstileSecret) return json({ ok: false, error: "Falta configurar la clave secreta de Turnstile." }, 500);
  if (turnstileSecret) {
    if (typeof turnstileToken !== "string" || !turnstileToken ||
        !(await verifyTurnstile(turnstileToken, turnstileSecret, request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()))) {
      return json({ ok: false, error: "No se pudo validar Turnstile." }, 400);
    }
  }

  const adminClient = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await adminClient.from("reviews").insert({
    name: review.name.trim(), rating: review.rating, body: review.body.trim(), photo_path: review.photo_path || null, status: "pending",
  });
  if (error) return json({ ok: false, error: "No se pudo guardar la reseña." }, 500);
  return json({ ok: true });
});
