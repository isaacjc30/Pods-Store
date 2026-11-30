// Nieve de fondo con profundidad: copos cercanos grandes y rápidos, lejanos pequeños y lentos.
// Se desactiva si el usuario pide reducir movimiento.
(function () {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const total = window.innerWidth < 700 ? 24 : 58;
  const box = document.createElement("div");
  box.className = "snow";
  box.setAttribute("aria-hidden", "true");
  const frag = document.createDocumentFragment();
  for (let i = 0; i < total; i++) {
    const depth = Math.random(); // 0 = lejos, 1 = cerca
    const flake = document.createElement("i");
    flake.appendChild(document.createElement("b"));
    flake.style.setProperty("--x", (Math.random() * 100).toFixed(2) + "vw");
    flake.style.setProperty("--s", (2 + depth * 4.5).toFixed(1) + "px");
    flake.style.setProperty("--o", (0.3 + depth * 0.55).toFixed(2));
    flake.style.setProperty("--d", (16 - depth * 8 + Math.random() * 4).toFixed(1) + "s");
    flake.style.setProperty("--dl", (-Math.random() * 20).toFixed(1) + "s");
    flake.style.setProperty("--dx", (14 + Math.random() * 26).toFixed(0) + "px");
    flake.style.setProperty("--sw", (3 + Math.random() * 3).toFixed(1) + "s");
    flake.style.setProperty("--sd", (-Math.random() * 6).toFixed(1) + "s");
    frag.appendChild(flake);
  }
  box.appendChild(frag);
  document.body.prepend(box);
})();
