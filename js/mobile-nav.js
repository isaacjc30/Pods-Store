// Navegación inferior móvil y conexión con los controles existentes del sitio.
(() => {
  const nav = document.querySelector("[data-mobile-nav]");
  if (!nav) return;

  document.body.classList.add("mobile-nav-enabled");

  const home = nav.querySelector("[data-mobile-home]");
  const cartTab = nav.querySelector("[data-mobile-cart]");
  const helpTab = nav.querySelector("[data-mobile-help]");
  const badge = nav.querySelector("[data-mobile-count]");
  const indicator = nav.querySelector(".mobile-nav-indicator");
  const tabs = [...nav.querySelectorAll(".mobile-nav-item")];
  const helpDialog = document.getElementById("mobileHelpSheet");
  const helpOpeners = [...document.querySelectorAll("[data-help-open]")];
  const cartCount = document.getElementById("cartCount");
  const cartDrawer = document.getElementById("drawer");
  const chatPanel = document.getElementById("waChat");
  const chatLauncher = document.querySelector('.wa-launch[aria-controls="waChat"]');
  const pendingCartKey = "pods-mobile-open-cart";
  let sectionTab = home;
  let lastHelpOpener = null;
  let pendingHelpClose = null;
  let helpCloseTimer = 0;
  let previousCartCount = null;

  if (cartDrawer) cartTab.setAttribute("aria-controls", "drawer");
  else cartTab.removeAttribute("aria-controls");

  function moveIndicator(tab) {
    if (!tab || !indicator || nav.clientWidth === 0) return;
    const navRect = nav.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const x = tabRect.left + tabRect.width / 2 - navRect.left - indicator.offsetWidth / 2;
    nav.style.setProperty("--mobile-nav-indicator-x", `${Math.round(x)}px`);
  }

  function setActive(tab) {
    if (!tab) return;
    tabs.forEach((item) => {
      const active = item === tab;
      item.classList.toggle("is-active", active);
      if (active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
    requestAnimationFrame(() => moveIndicator(tab));
  }

  function restoreSectionTab() {
    const helpOpen = helpDialog?.open || (chatPanel && !chatPanel.hidden);
    const cartOpen = cartDrawer && cartDrawer.classList.contains("open");
    helpOpeners.forEach((button) => button.setAttribute("aria-expanded", String(Boolean(helpDialog?.open))));
    cartTab.setAttribute("aria-expanded", String(Boolean(cartOpen)));
    if (helpOpen) setActive(helpTab);
    else if (cartOpen) setActive(cartTab);
    else setActive(sectionTab);
  }

  function storedCartCount() {
    try {
      const cart = JSON.parse(localStorage.getItem("pods-cart-v1") || "{}");
      return Object.values(cart).reduce((sum, quantity) => {
        const n = Number(quantity);
        return sum + (Number.isInteger(n) && n > 0 ? n : 0);
      }, 0);
    } catch (_) {
      return 0;
    }
  }

  function syncCartCount() {
    const count = cartCount
      ? Math.max(0, Number.parseInt(cartCount.textContent, 10) || 0)
      : storedCartCount();
    badge.textContent = String(count);
    badge.hidden = count === 0;
    cartTab.setAttribute("aria-label", count === 1 ? "Abrir carrito, 1 producto" : `Abrir carrito, ${count} productos`);

    if (previousCartCount !== null && count !== previousCartCount && count > 0) {
      badge.classList.remove("is-bouncing");
      void badge.offsetWidth;
      badge.classList.add("is-bouncing");
    }
    previousCartCount = count;
  }

  function closeHelpSheet({ restoreFocus = true, afterClose = null } = {}) {
    if (!helpDialog?.open) {
      afterClose?.();
      return;
    }
    if (helpCloseTimer) return;

    pendingHelpClose = { restoreFocus, afterClose };
    helpOpeners.forEach((button) => button.setAttribute("aria-expanded", "false"));
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) {
      helpDialog.close();
      return;
    }

    helpDialog.classList.add("is-closing");
    helpCloseTimer = window.setTimeout(() => {
      helpCloseTimer = 0;
      helpDialog.close();
    }, 240);
  }

  function openHelpSheet(opener) {
    if (!helpDialog) return;
    lastHelpOpener = opener;
    pendingHelpClose = null;
    helpDialog.classList.remove("is-closing", "is-open");
    nav.classList.add("is-help-open");
    if (!helpDialog.open) helpDialog.showModal();
    helpOpeners.forEach((button) => button.setAttribute("aria-expanded", String(button === opener)));
    setActive(helpTab);
    requestAnimationFrame(() => requestAnimationFrame(() => helpDialog.classList.add("is-open")));
  }

  home.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    sectionTab = home;
    setActive(home);
  });

  nav.querySelectorAll("[data-mobile-section]").forEach((link) => {
    const sectionId = link.dataset.mobileSection;
    const target = document.getElementById(sectionId);
    link.href = target ? `#${sectionId}` : `index.html#${sectionId}`;
    link.addEventListener("click", () => {
      if (target) {
        sectionTab = link;
        setActive(link);
      }
    });
  });

  helpOpeners.forEach((button) => button.addEventListener("click", () => openHelpSheet(button)));

  if (helpDialog) {
    helpDialog.querySelector("[data-help-close]")?.addEventListener("click", () => closeHelpSheet());
    helpDialog.addEventListener("click", (event) => {
      if (event.target === helpDialog) closeHelpSheet();
    });
    helpDialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      closeHelpSheet();
    });
    helpDialog.addEventListener("close", () => {
      window.clearTimeout(helpCloseTimer);
      helpCloseTimer = 0;
      helpDialog.classList.remove("is-open", "is-closing");
      nav.classList.remove("is-help-open");
      const closeAction = pendingHelpClose;
      pendingHelpClose = null;
      restoreSectionTab();
      if (closeAction?.restoreFocus !== false) {
        (lastHelpOpener || helpTab)?.focus({ preventScroll: true });
      }
      closeAction?.afterClose?.();
    });

    helpDialog.querySelectorAll("[data-help-destination]").forEach((link) => {
      const id = link.dataset.helpDestination;
      link.href = document.getElementById(id) ? `#${id}` : `index.html#${id}`;
      link.addEventListener("click", () => closeHelpSheet());
    });

    const whatsappLink = helpDialog.querySelector("[data-help-whatsapp]");
    if (typeof CONFIG !== "undefined" && CONFIG.whatsapp && whatsappLink) {
      whatsappLink.href = `https://wa.me/${encodeURIComponent(CONFIG.whatsapp)}`;
    }

    helpDialog.querySelector("[data-help-chat]")?.addEventListener("click", () => {
      closeHelpSheet({ restoreFocus: false, afterClose: () => chatLauncher?.click() });
    });
  }

  cartTab.addEventListener("click", () => {
    const openButton = document.getElementById("openCart");
    if (openButton) {
      openButton.click();
      restoreSectionTab();
      return;
    }

    let saved = false;
    try {
      sessionStorage.setItem(pendingCartKey, "1");
      saved = true;
    } catch (_) {}
    const index = new URL("index.html", location.href);
    if (!saved) index.searchParams.set("mobileCart", "1");
    location.assign(index.href);
  });

  function openPendingCart() {
    const params = new URLSearchParams(location.search);
    let pending = params.get("mobileCart") === "1";
    try {
      pending = sessionStorage.getItem(pendingCartKey) === "1" || pending;
      if (pending) sessionStorage.removeItem(pendingCartKey);
    } catch (_) {}
    if (!pending) return;

    if (params.has("mobileCart")) {
      params.delete("mobileCart");
      const query = params.toString();
      history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash}`);
    }

    const open = () => document.getElementById("openCart")?.click();
    const welcome = document.querySelector(".welcome-modal");
    if (welcome?.open) welcome.addEventListener("close", () => setTimeout(open, 0), { once: true });
    else setTimeout(open, 0);
  }

  if (cartCount) {
    new MutationObserver(syncCartCount).observe(cartCount, { childList: true, characterData: true, subtree: true });
  }
  window.addEventListener("storage", (event) => {
    if (event.key === "pods-cart-v1") syncCartCount();
  });

  if (cartDrawer) {
    new MutationObserver(restoreSectionTab).observe(cartDrawer, { attributes: true, attributeFilter: ["class"] });
  }
  if (chatPanel) {
    new MutationObserver(restoreSectionTab).observe(chatPanel, { attributes: true, attributeFilter: ["hidden"] });
  }

  const textFieldSelector = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="hidden"]), textarea, select, [contenteditable="true"]';
  document.addEventListener("focusin", (event) => {
    if (event.target.matches?.(textFieldSelector)) nav.classList.add("is-keyboard");
  });
  document.addEventListener("focusout", () => {
    setTimeout(() => {
      if (!document.activeElement.matches?.(textFieldSelector)) nav.classList.remove("is-keyboard");
    }, 0);
  });

  const sectionTabs = new Map([
    ["inicio", home],
    ["catalogo", nav.querySelector('[data-mobile-section="catalogo"]')],
    ["ofertas", nav.querySelector('[data-mobile-section="ofertas"]')],
  ]);
  const hashTab = sectionTabs.get(location.hash.slice(1));
  if (hashTab) sectionTab = hashTab;

  const observedSections = [...sectionTabs.entries()]
    .map(([id, tab]) => ({ section: document.getElementById(id), tab }))
    .filter((entry) => entry.section && entry.tab);

  if ("IntersectionObserver" in window && observedSections.length) {
    const sectionObserver = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (!visible.length) return;
      const nextTab = sectionTabs.get(visible[0].target.id);
      if (!nextTab) return;
      sectionTab = nextTab;
      restoreSectionTab();
    }, { rootMargin: "-16% 0px -62% 0px", threshold: 0 });
    observedSections.forEach(({ section }) => sectionObserver.observe(section));
  }

  window.addEventListener("resize", () => requestAnimationFrame(() => moveIndicator(nav.querySelector(".is-active"))));
  window.addEventListener("pageshow", openPendingCart);
  syncCartCount();
  setActive(sectionTab);
  openPendingCart();
})();
