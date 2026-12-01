// La consulta pública usa una función SQL que solo devuelve estado y vencimiento de garantía.
const trackingForm = document.getElementById("trackingForm");
const trackingMessage = document.getElementById("trackingMessage");
const trackingResult = document.getElementById("trackingResult");
const statusLabels = { nuevo: "Nuevo", confirmado: "Confirmado", entregado: "Entregado", cancelado: "Cancelado" };
trackingForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  trackingResult.hidden = true;
  const id = document.getElementById("orderId").value.trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    trackingMessage.textContent = "Escribe un número de pedido UUID válido.";
    return;
  }
  if (!window.PSB?.ready) {
    trackingMessage.textContent = "El seguimiento requiere que el backend esté configurado.";
    return;
  }
  trackingMessage.textContent = "Buscando pedido…";
  const order = await PSB.trackOrder(id);
  if (!order) {
    trackingMessage.textContent = "No encontramos un pedido con ese número.";
    return;
  }
  document.getElementById("trackingStatus").textContent = statusLabels[order.status] || order.status;
  document.getElementById("trackingWarranty").textContent = order.warranty_until
    ? new Intl.DateTimeFormat("es-MX", { dateStyle: "long", timeZone: "America/Mexico_City" }).format(new Date(`${order.warranty_until}T00:00:00`))
    : "Sin fecha registrada";
  trackingMessage.textContent = "";
  trackingResult.hidden = false;
});
