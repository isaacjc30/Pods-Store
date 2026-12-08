// Nieve SVG del tema festivo; conserva la API usada por holiday-banner.js.
(function () {
  let holidayEnabled = false;
  let resizeTimer = 0;
  const media = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  const svgNamespace = "http://www.w3.org/2000/svg";

  function removeSnow() {
    document.querySelector(".snow")?.remove();
  }

  function createSvgElement(name, attributes) {
    const element = document.createElementNS(svgNamespace, name);
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
    return element;
  }

  function addSnow() {
    if (!holidayEnabled) return;
    if (media?.matches) {
      removeSnow();
      return;
    }
    if (document.querySelector(".snow")) return;
    const total = Math.max(24, Math.min(60, Math.round(window.innerWidth / 24)));
    const box = document.createElement("div");
    box.className = "snow";
    box.setAttribute("aria-hidden", "true");
    const definitions = createSvgElement("svg", { class: "snow-defs", focusable: "false" });
    const defs = createSvgElement("defs", {});
    const arm = createSvgElement("g", {
      id: "snow-arm",
      fill: "none",
      stroke: "#eaf5ff",
      "stroke-width": "1.35",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    });
    arm.appendChild(createSvgElement("path", {
      d: "M12 12V2 M12 4 9 7 M12 4 15 7 M12 8 10 10 M12 8 14 10",
    }));
    defs.appendChild(arm);
    definitions.appendChild(defs);
    box.appendChild(definitions);

    const frag = document.createDocumentFragment();
    for (let i = 0; i < total; i++) {
      const depth = i % 3;
      const settings = [
        { minSize: 8, maxSize: 12, minOpacity: 0.28, maxOpacity: 0.42, fall: 30, sway: 5 },
        { minSize: 14, maxSize: 19, minOpacity: 0.45, maxOpacity: 0.65, fall: 20, sway: 4 },
        { minSize: 21, maxSize: 28, minOpacity: 0.66, maxOpacity: 0.9, fall: 12, sway: 3 },
      ][depth];
      const opacity = settings.minOpacity + Math.random() * (settings.maxOpacity - settings.minOpacity);
      const fallDuration = settings.fall + Math.random() * 6;
      const flake = document.createElement("span");
      flake.className = `snowflake snowflake--depth-${depth}`;
      flake.dataset.depth = String(depth);
      flake.style.setProperty("--snow-x", `${(Math.random() * 100).toFixed(2)}%`);
      flake.style.setProperty("--snow-size", `${(settings.minSize + Math.random() * (settings.maxSize - settings.minSize)).toFixed(1)}px`);
      flake.style.setProperty("--snow-opacity", opacity.toFixed(2));
      flake.style.setProperty("--snow-opacity-low", (opacity * 0.68).toFixed(2));
      flake.style.setProperty("--snow-fall-duration", `${fallDuration.toFixed(1)}s`);
      flake.style.setProperty("--snow-fall-delay", `${(-Math.random() * fallDuration).toFixed(1)}s`);
      flake.style.setProperty("--snow-fade-duration", `${(2 + Math.random() * 3).toFixed(1)}s`);
      flake.style.setProperty("--snow-fade-delay", `${(-Math.random() * 4).toFixed(1)}s`);
      flake.style.setProperty("--snow-sway-duration", `${(settings.sway + Math.random() * 3).toFixed(1)}s`);
      flake.style.setProperty("--snow-sway-delay", `${(-Math.random() * 5).toFixed(1)}s`);
      flake.style.setProperty("--snow-drift", `${(5 + depth * 5 + Math.random() * 8).toFixed(1)}px`);

      const svg = createSvgElement("svg", {
        class: "snowflake-art",
        viewBox: "0 0 24 24",
        "aria-hidden": "true",
        focusable: "false",
      });
      for (let armIndex = 0; armIndex < 6; armIndex++) {
        svg.appendChild(createSvgElement("use", {
          href: "#snow-arm",
          transform: `rotate(${armIndex * 60} 12 12)`,
        }));
      }
      flake.appendChild(svg);
      frag.appendChild(flake);
    }
    box.appendChild(frag);
    document.body.prepend(box);
  }

  window.setHolidaySnow = (enabled) => {
    holidayEnabled = Boolean(enabled);
    if (holidayEnabled) addSnow();
    else removeSnow();
  };
  window.addEventListener("resize", () => {
    if (!holidayEnabled) return;
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      removeSnow();
      addSnow();
    }, 150);
  }, { passive: true });
  media?.addEventListener?.("change", () => {
    if (media.matches) removeSnow();
    else addSnow();
  });
})();
