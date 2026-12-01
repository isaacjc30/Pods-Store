// ===== Reseñas de compradores (desde el backend) =====
// Muestra solo las reseñas aprobadas y el formulario para enviar una nueva (queda pendiente).
(function () {
  const list = document.getElementById("dbReviews");
  const form = document.getElementById("reviewForm");
  if (!list || !form) return;
  const msg = document.getElementById("reviewMsg");
  const details = document.getElementById("reviewBox");

  if (!window.PSB || !PSB.ready) {
    if (details) details.hidden = true;
    return;
  }

  const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);
  const dateFmt = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric" });
  const siteKey = String(CONFIG.turnstileSiteKey || "REEMPLAZAR");
  const captchaBox = document.getElementById("turnstileWidget");
  let captchaWidget = null;

  if (captchaBox && siteKey && !/REEMPLAZAR/i.test(siteKey)) {
    captchaBox.hidden = false;
    const renderCaptcha = () => {
      if (!window.turnstile || captchaWidget !== null) return;
      captchaWidget = window.turnstile.render(captchaBox, { sitekey: siteKey, theme: "dark" });
    };
    if (window.turnstile) renderCaptcha();
    else {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.onload = renderCaptcha;
      script.onerror = () => { captchaBox.hidden = true; };
      document.head.append(script);
    }
  }

  function reviewLimitReached() {
    try {
      const now = Date.now();
      const recent = JSON.parse(localStorage.getItem("pods-review-attempts-v1") || "[]").filter((time) => Number(time) > now - 3600000);
      return recent.length >= 3;
    } catch (_) { return false; }
  }
  function recordReview() {
    try {
      const now = Date.now();
      const recent = JSON.parse(localStorage.getItem("pods-review-attempts-v1") || "[]").filter((time) => Number(time) > now - 3600000);
      localStorage.setItem("pods-review-attempts-v1", JSON.stringify([...recent, now]));
    } catch (_) {}
  }

  function card(r) {
    const el = document.createElement("article");
    el.className = "db-review";
    el.innerHTML = `<div class="db-stars" aria-label="${r.rating} de 5"></div><p class="db-body"></p><div class="db-meta"><strong></strong><span></span></div>`;
    el.querySelector(".db-stars").textContent = stars(r.rating);
    el.querySelector(".db-body").textContent = r.body;
    el.querySelector(".db-meta strong").textContent = r.name;
    el.querySelector(".db-meta span").textContent = dateFmt.format(new Date(r.created_at));
    if (r.photo_path) {
      const img = document.createElement("img");
      img.loading = "lazy";
      img.alt = "Foto enviada por " + r.name;
      img.src = PSB.photoUrl(r.photo_path);
      el.prepend(img);
    }
    return el;
  }

  async function load() {
    const rows = await PSB.approvedReviews();
    list.replaceChildren(...rows.map(card));
    list.hidden = rows.length === 0;
  }
  load();

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    // Campo trampa: los robots lo llenan, las personas no lo ven
    if (form.website.value) return;
    if (reviewLimitReached()) {
      msg.textContent = "Ya enviaste tres reseñas en la última hora desde este navegador. Intenta más tarde.";
      return;
    }
    const name = form.name.value.trim();
    const body = form.body.value.trim();
    const rating = Number(form.rating.value);
    const file = form.photo.files[0] || null;
    const turnstileToken = captchaWidget !== null && window.turnstile ? window.turnstile.getResponse(captchaWidget) : "";
    if (captchaBox && !captchaBox.hidden && !turnstileToken) {
      msg.textContent = "Completa la verificación antes de enviar tu reseña.";
      return;
    }
    if (file && file.size > 3 * 1024 * 1024) {
      msg.textContent = "La foto pesa más de 3 MB. Elige una más ligera.";
      return;
    }
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    msg.textContent = "Enviando…";
    const res = await PSB.submitReview({ name, rating, body, file, turnstileToken });
    btn.disabled = false;
    if (res.ok) {
      recordReview();
      form.reset();
      if (captchaWidget !== null && window.turnstile) window.turnstile.reset(captchaWidget);
      msg.textContent = "¡Gracias! Tu reseña se publicará cuando la revisemos.";
    } else {
      msg.textContent = "No pudimos enviar tu reseña. Intenta de nuevo en un momento.";
    }
  });
})();
