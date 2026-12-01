// Ejecución manual desde la pestaña Productos. Inserta solo IDs faltantes;
// los valores editados en Supabase no se sobrescriben.
window.importConfiguredProducts = async function (client, config) {
  if (!client || !config?.products?.length) return { ok: false, error: "No hay cliente o catálogo local." };
  const rows = config.products.map((p, sort) => ({
    id: p.id,
    name: p.name,
    tag: p.tag || "",
    price: Number(p.price),
    reference_price: p.referencePrice ?? null,
    reference_verified: p.referenceVerified === true,
    desc: p.desc || "",
    images: Array.isArray(p.images) ? p.images : [],
    available: p.available !== false,
    stock: Number.isInteger(p.stock) && p.stock >= 0 ? p.stock : 0,
    offer_until: null,
    sort,
    bestseller: p.bestseller === true,
    newest: p.newest === true,
  }));
  const { error } = await client.from("products").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
  return error ? { ok: false, error: error.message } : { ok: true, count: rows.length };
};
