if ('scrollRestoration' in history) {
  history.scrollRestoration = 'manual';
}

window.onbeforeunload = function () {
  window.scrollTo(0, 0);
};
// Elementos compartidos por la portada, las fichas de producto y las páginas legales.


(() => {
  const holiday = document.querySelector("[data-holiday]");
  const holidayBar = document.querySelector(".xmas-bar");
  const applyHolidayMode = (enabled) => {
    document.documentElement.classList.toggle("holiday-off", !enabled);
    if (holidayBar) holidayBar.hidden = !enabled;
    window.setHolidaySnow?.(enabled);
    if (!enabled || !holidayBar || !holiday || typeof CONFIG === "undefined") return;
    holidayBar.hidden = false;
    holiday.textContent = CONFIG.holiday?.text || "";
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const christmas = new Date(now.getFullYear(), 11, 25);
    if (now > christmas) {
      holidayBar.hidden = true;
    } else {
      const days = Math.ceil((christmas - now) / 86400000);
      holiday.textContent = `${days} ${days === 1 ? "día" : "días"} para Navidad · ${CONFIG.holiday?.text || ""} · Último pedido para entrega antes del 25`;
    }
  };
  applyHolidayMode(true);

  function renderAnnouncement(value) {
    document.querySelector(".site-announcement")?.remove();
    if (!value || value.enabled !== true || !String(value.text || "").trim()) return;
    const bar = document.createElement("aside");
    bar.className = "site-announcement";
    const text = String(value.text).trim();
    const href = String(value.link || "").trim();
    if (href) {
      try {
        const url = new URL(href, location.href);
        if (["http:", "https:"].includes(url.protocol)) {
          const link = document.createElement("a");
          link.href = url.href;
          if (url.origin !== location.origin) { link.target = "_blank"; link.rel = "noopener noreferrer"; }
          link.textContent = text;
          bar.append(link);
        }
      } catch (_) {}
    }
    if (!bar.childElementCount) bar.textContent = text;
    document.body.prepend(bar);
  }

  if (window.PSB?.ready) {
    PSB.siteSettings().then((settings) => {
      if (!settings) return;
      const holidayValue = settings.holiday_mode;
      const holidayEnabled = typeof holidayValue === "boolean"
        ? holidayValue
        : holidayValue && typeof holidayValue.enabled === "boolean" ? holidayValue.enabled : true;
      applyHolidayMode(holidayEnabled);
      renderAnnouncement(settings.announcement);
    });
  }

  const socialBar = document.querySelector(".xmas-bar");
  const socialIcons = {
    instagram: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="18" cy="6" r="1" class="icon-fill"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="icon-fill" d="M13.4 21v-8h2.7l.4-3h-3.1V8.1c0-.9.3-1.5 1.6-1.5h1.7V3.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V10H7.2v3h2.8v8z"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="icon-fill" d="M19.6 7.2a6.4 6.4 0 0 1-4.1-1.5v8.1a5.8 5.8 0 1 1-5-5.8v3.1a2.8 2.8 0 1 0 2 2.7V2.5h3a6.3 6.3 0 0 0 4.1 3.4z"/></svg>',
  };
  if (socialBar && typeof CONFIG !== "undefined" && CONFIG.social) {
    const group = document.createElement("nav");
    group.className = "header-social";
    group.setAttribute("aria-label", "Redes sociales");
    Object.entries(socialIcons).forEach(([name, icon]) => {
      const url = CONFIG.social[name];
      if (!url) return;
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.setAttribute("aria-label", name[0].toUpperCase() + name.slice(1));
      link.title = name[0].toUpperCase() + name.slice(1);
      link.innerHTML = icon;
      group.appendChild(link);
    });
    if (group.childElementCount) socialBar.appendChild(group);
  }

  let dismissed = false;
  try { dismissed = sessionStorage.getItem("pods-welcome-dismissed") === "1"; } catch (_) {}
  const navigationType = performance.getEntriesByType("navigation")[0]?.type || "navigate";
  const showOnLoad = !dismissed || navigationType === "reload";

  const dialog = document.createElement("dialog");
  dialog.className = "welcome-modal";
  dialog.setAttribute("aria-labelledby", "welcomeTitle");
  const panel = document.createElement("div");
  panel.className = "welcome-panel";
  const close = document.createElement("button");
  close.className = "welcome-close";
  close.type = "button";
  close.setAttribute("aria-label", "Cerrar anuncio");
  close.textContent = "×";
  const title = document.createElement("p");
  title.className = "welcome-eyebrow";
  title.id = "welcomeTitle";
  title.textContent = "Pods Store MX";
  const message = document.createElement("p");
  message.className = "welcome-message";
  message.textContent = "Entregas presenciales y envíos a todo México, y pago en efectivo o transferencia.";
  panel.append(close, title, message);
  dialog.appendChild(panel);
  document.body.appendChild(dialog);
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    try { sessionStorage.setItem("pods-welcome-dismissed", "1"); } catch (_) {}
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  const isHomePage = /\/(?:index\.html)?$/.test(location.pathname);
  document.querySelectorAll(".brand").forEach((logoLink) => {
    logoLink.addEventListener("click", (event) => {
      if (isHomePage) {
        event.preventDefault();
        if (!dialog.open) dialog.showModal();
      } else {
        try { sessionStorage.removeItem("pods-welcome-dismissed"); } catch (_) {}
      }
    });
  });
  if (showOnLoad) dialog.showModal();
})();

document.addEventListener("click", (event) => {
  const link = event.target.closest('a[href^="https://wa.me/"]');
  if (!link || !window.PSB?.ready) return;
  const productId = link.dataset.waShare || new URLSearchParams(location.search).get("id") || null;
  PSB.trackEvent("whatsapp_open", productId);
});

// Microinteracciones: encabezado con sombra al bajar, revelado al hacer scroll
// y barra del carrito con el contador y el botón para enviar por WhatsApp.
(() => {
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const header = document.querySelector(".site-header");
  if (header) {
    const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 8);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  if (!reduce && "IntersectionObserver" in window) {
    document.documentElement.classList.add("js");
    const targets = document.querySelectorAll(
      ".sec-head, .benefit, .step, .info-card, .acc, .community-box, .contact, .callouts p, .ref-grid > *, .foot-col"
    );
    targets.forEach((el) => el.classList.add("reveal"));
    const io = new IntersectionObserver(
      (entries) => entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      }),
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    targets.forEach((el) => io.observe(el));
  }

  const count = document.getElementById("cartCount");
  const openBtn = document.getElementById("openCart");
  if (count && openBtn) {
    const dock = document.createElement("div");
    dock.className = "cart-dock";
    dock.hidden = true;
    dock.innerHTML = '<span class="dock-text"><b data-dock-count>0</b> en tu carrito</span><button type="button" class="dock-btn">Ver y enviar por WhatsApp</button>';
    document.body.appendChild(dock);
    const dockCount = dock.querySelector("[data-dock-count]");
    const sync = () => {
      const n = Number(count.textContent) || 0;
      dock.hidden = n === 0;
      dockCount.textContent = n;
    };
    new MutationObserver(sync).observe(count, { childList: true, characterData: true, subtree: true });
    dock.querySelector(".dock-btn").addEventListener("click", () => openBtn.click());
    sync();
  }
})();

// ===== Chat de WhatsApp dentro de la web =====
// Responde preguntas frecuentes con los datos de config.js. Lo que no sepa se envía a WhatsApp.
(function () {
  if (typeof CONFIG === "undefined" || !CONFIG.whatsapp) return;

  const waUrl = (t) => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(t)}`;
  const money = (n) => new Intl.NumberFormat("es-MX", { style: "currency", currency: CONFIG.currency || "MXN", maximumFractionDigits: 0 }).format(n);
  const zones = (CONFIG.zones || []).join(", ");

  const topics = [
    { label: "Precios", re: /precio|cuánto|cuanto|costo|vale/i, answer: () => {
      const list = CONFIG.products.filter((p) => p.available !== false).map((p) => `• ${p.name}: ${money(p.price)}`);
      return "Estos son los precios actuales:\n" + list.join("\n") + "\n\nConfirmamos el precio final por WhatsApp antes de cobrar.";
    } },
    { label: "Entregas", re: /entreg|envío|envio|zona|cdmx|metro|méxico|mexico/i, answer: () =>
      `Hacemos entregas presenciales en CDMX (${zones}) y envíos a todo México. El punto, la fecha y el horario se acuerdan por WhatsApp.` },
    { label: "Garantía", re: /garant/i, answer: () =>
      `Ofrecemos garantía de ${CONFIG.warrantyDays} días naturales. Te explicamos cómo solicitarla al confirmar tu pedido.` },
    { label: "Pagos", re: /pag|efectivo|transfer|tarjeta/i, answer: () =>
      "Aceptamos efectivo o transferencia, acordados antes de la entrega. En la web no se cobra nada: el pedido se confirma por WhatsApp." },
    { label: "Disponibilidad", re: /disponib|stock|hay |agotad/i, answer: () =>
      "La disponibilidad se confirma por WhatsApp. Si un modelo aparece como Agotado, no se puede agregar al carrito." },
  ];
  const fallback = "Eso lo confirmamos directo por WhatsApp. Usa el botón de abajo y te respondemos ahí.";
  const greeting = "Hola 👋 Pregunta por precios, entregas, garantía, pagos o disponibilidad. Si prefieres, continuamos por WhatsApp.";

  // Botón flotante (reemplaza al enlace fijo anterior)
  const launch = document.createElement("button");
  launch.type = "button";
  launch.className = "wa-float wa-launch";
  launch.setAttribute("aria-label", "Abrir chat de Pods Store MX");
  launch.setAttribute("aria-controls", "waChat");
  launch.setAttribute("aria-expanded", "false");
  launch.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.5.3-.5.8-1.5.1-.2 0-.4 0-.5l-.8-1.9c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.6.7 2.3.7 3.1.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg>';

  const panel = document.createElement("section");
  panel.id = "waChat";
  panel.className = "wa-chat";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Chat de Pods Store MX");
  panel.hidden = true;
  panel.innerHTML = `
    <div class="wa-head">
      <span class="wa-av" aria-hidden="true">PS</span>
      <div><strong>Pods Store MX</strong><small><i aria-hidden="true"></i> En línea · chat de la web</small></div>
      <button type="button" class="wa-x" aria-label="Cerrar chat">×</button>
    </div>
    <div class="wa-log" role="log" aria-live="polite"></div>
    <div class="wa-chips"></div>
    <form class="wa-form">
      <input type="text" maxlength="200" placeholder="Escribe tu pregunta" aria-label="Escribe tu pregunta" autocomplete="off">
      <button type="submit">Enviar</button>
    </form>
    <a class="wa-open" target="_blank" rel="noopener" href="#">Seguir en WhatsApp</a>`;

  document.body.append(launch, panel);
  const log = panel.querySelector(".wa-log");
  const chips = panel.querySelector(".wa-chips");
  const form = panel.querySelector(".wa-form");
  const input = form.querySelector("input");
  const openWa = panel.querySelector(".wa-open");
  let lastQuestion = "";

  const bubble = (text, who) => {
    const div = document.createElement("div");
    div.className = `wa-msg ${who}`;
    div.textContent = text;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
  };

  // Con backend: el mensaje se guarda para que el equipo lo lea y responda.
  const backend = () => Boolean(window.PSB && PSB.ready);
  const seen = new Set();
  let historyLoaded = false;
  let poll = null;

  const ask = (text) => {
    const q = text.trim();
    if (!q) return;
    lastQuestion = q;
    bubble(q, "me");
    if (backend()) PSB.sendChat(q).then((id) => { if (id) seen.add(id); });
    const hit = topics.find((t) => t.re.test(q));
    const reply = hit ? hit.answer() : (backend()
      ? "Lo revisa el equipo y te responde en este mismo chat. Si prefieres, sigue por WhatsApp con el botón de abajo."
      : fallback);
    setTimeout(() => bubble(reply, "bot"), 350);
    openWa.href = waUrl(`Hola, Pods Store MX. Tengo una duda: ${q}`);
  };

  // Trae respuestas del equipo. Los mensajes del visitante solo se cargan al abrir (historial).
  async function sync() {
    const rows = await PSB.fetchChat();
    rows.forEach((m) => {
      if (seen.has(m.id)) return;
      if (m.from_admin) { seen.add(m.id); bubble(m.body, "team"); }
      else if (!historyLoaded) { seen.add(m.id); bubble(m.body, "me"); }
    });
    historyLoaded = true;
  }

  topics.forEach((t) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = t.label;
    b.addEventListener("click", () => ask(t.label));
    chips.appendChild(b);
  });
  openWa.href = waUrl("Hola, Pods Store MX. Quiero más información.");

  const setOpen = (open) => {
    panel.hidden = !open;
    launch.setAttribute("aria-expanded", String(open));
    clearInterval(poll);
    poll = null;
    if (!open) return;
    if (backend()) PSB.trackEvent("chat_open");
    const start = () => {
      if (!log.children.length) bubble(greeting, "bot");
      input.focus();
    };
    if (backend()) {
      sync().then(start);
      poll = setInterval(() => { if (!document.hidden) sync(); }, 5000);
    } else {
      start();
    }
  };
  launch.addEventListener("click", () => setOpen(panel.hidden));
  panel.querySelector(".wa-x").addEventListener("click", () => { setOpen(false); launch.focus(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !panel.hidden) { setOpen(false); launch.focus(); }
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    ask(input.value);
    input.value = "";
  });
})();
