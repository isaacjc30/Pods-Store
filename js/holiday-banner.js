// Muestra el contador de Navidad usando la hora fija de Ciudad de México (UTC-06:00).
(function () {
  const bar = document.querySelector(".xmas-bar");
  if (!bar) return;
  const title = bar.querySelector("[data-holiday]");
  const countdown = bar.querySelector("[data-holiday-countdown]");
  if (!title || !countdown) return;

  const holidayTitle = "Feliz Navidad y próspero año nuevo";
  const mexicoDate = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Mexico_City", year: "numeric", month: "numeric", day: "numeric",
  });
  let enabled = false;
  let timer = null;

  function updateCountdown() {
    title.textContent = holidayTitle;
    if (!enabled) {
      bar.hidden = true;
      countdown.hidden = true;
      countdown.textContent = "";
      return;
    }

    document.documentElement.classList.toggle("holiday-off", !enabled);
    window.setHolidaySnow?.(enabled);
    bar.hidden = false;
    const now = Date.now();
    const dateParts = Object.fromEntries(mexicoDate.formatToParts(now).map((part) => [part.type, Number(part.value)]));
    if (dateParts.month === 12 && dateParts.day === 25) {
      countdown.hidden = true;
      countdown.textContent = "";
      bar.classList.add("holiday-countdown-hidden");
      return;
    }

    let target = Date.UTC(dateParts.year, 11, 25, 6, 0, 0);
    if (now >= target) target = Date.UTC(dateParts.year + 1, 11, 25, 6, 0, 0);
    const secondsLeft = Math.max(0, Math.floor((target - now) / 1000));
    const days = Math.floor(secondsLeft / 86400);
    const hours = Math.floor((secondsLeft % 86400) / 3600);
    const minutes = Math.floor((secondsLeft % 3600) / 60);
    const seconds = secondsLeft % 60;
    const twoDigits = (value) => String(value).padStart(2, "0");

    countdown.textContent = days > 0
      ? `Faltan ${days} ${days === 1 ? "día" : "días"}, ${twoDigits(hours)} horas, ${twoDigits(minutes)} minutos y ${twoDigits(seconds)} segundos para Navidad`
      : `Faltan ${twoDigits(hours)} horas, ${twoDigits(minutes)} minutos y ${twoDigits(seconds)} segundos para Navidad`;
    countdown.hidden = false;
    bar.classList.remove("holiday-countdown-hidden");
  }

  window.setHolidayBannerEnabled = (value) => {
    enabled = Boolean(value);
    document.documentElement.classList.toggle("holiday-off", !enabled);
    window.setHolidaySnow?.(enabled);
    if (timer) clearInterval(timer);
    timer = null;
    updateCountdown();
    if (enabled) timer = setInterval(updateCountdown, 1000);
  };

  if (window.PSB?.ready) {
    bar.hidden = true;
    countdown.hidden = true;
    PSB.siteSettings().then((settings) => {
      const value = settings?.holiday_mode;
      const isEnabled = typeof value === "boolean"
        ? value
        : value && typeof value.enabled === "boolean" ? value.enabled : true;
      window.setHolidayBannerEnabled(isEnabled);
    }).catch(() => window.setHolidayBannerEnabled(true));
  } else {
    window.setHolidayBannerEnabled(true);
  }
})();
