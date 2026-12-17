/* xyz shared helpers: all talking to server.js happens here.
   Loaded before every page script. Pages must be served by the same Express
   server (put these files in its "public" folder) so the sessionId cookie works. */
window.XYZ = (() => {
  /* ---- 1. SET THESE TO MATCH YOUR DATABASE ------------------------------
     Category name shown on the site -> category_id in your "products" table.
     The ids below are placeholders in menu order: CHECK THEM. */
  const CATEGORY_IDS = {
    "USA Premium": 1, "UK Premium": 2, "General Health": 3, "Pain Relief": 4,
    "Cardiac Care": 5, "Mental Health": 6, "Sexual Wellness": 7, "Skincare": 8,
    "Steroids": 9, "Women’s Health": 10, "Men’s Health": 11,
  };
  const RX_CATEGORIES = ["Mental Health", "Sexual Wellness", "Steroids"]; /* show the prescription notice */
  const SHIPPING_COST = 0;                                                 /* sent to /api/checkout */
  const CURRENCY = "USD";
  /* ------------------------------------------------------------------------ */

  const money = v => new Intl.NumberFormat("en-US", { style: "currency", currency: CURRENCY }).format(v || 0);
  const catName = id => Object.keys(CATEGORY_IDS).find(k => CATEGORY_IDS[k] === Number(id)) || "Other";
  const isRx = cat => RX_CATEGORIES.includes(cat);
  const hue = id => (Number(id) * 47 + 210) % 360;
  const pill = h => `<svg viewBox="0 0 40 20" style="--h:${Number(h) || 210}"><use href="#pill"/></svg>`;

  /* tiny DOM builder: text always goes in as text, never as HTML */
  const h = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
    kids.flat().forEach(k => e.append(k));
    return e;
  };

  async function api(url, opts = {}) {
    const r = await fetch(url, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      ...opts,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    let d = null;
    try { d = await r.json(); } catch { /* not JSON */ }
    if (!r.ok || (d && d.success === false)) throw new Error((d && (d.message || d.error)) || `Request failed (${r.status})`);
    return d;
  }

  /* One price rule, the same one server.js uses: offer price, else box price, else pill price x qty */
  const variantPrice = v => Number(v.offer_price) || Number(v.price_per_box) || (Number(v.price_per_pill) * Number(v.qty)) || 0;
  const variantLabel = v => [v.unit_value, v.unit_type].filter(Boolean).join(" ") + (v.qty ? " × " + v.qty : "");

  const shape = (p, variants = []) => ({
    id: p.product_id,
    name: p.product_name,
    cat: catName(p.category_id),
    categoryId: p.category_id,
    image_url: p.image_url || "",
    raw: p,
    variants: variants
      .map(v => ({ id: v.variation_id, price: variantPrice(v), label: variantLabel(v), raw: v }))
      .sort((a, b) => a.price - b.price),
  });

  /* every product with its options (two calls, joined here) */
  async function catalogue() {
    const [prods, vars] = await Promise.all([api("/products?categoryID=all"), api("/product-prices")]);
    const by = {};
    vars.forEach(v => (by[v.product_id] ||= []).push(v));
    return prods.map(p => shape(p, by[p.product_id] || []));
  }

  async function loadCount() { try { $("#cnt").textContent = Number((await getJSON("/api/cart/count")).count) || 0; } catch (e) { /* keep 0 */ } }

  /* ---- pack (cart) ---- */
  const getCart = async () => (await api("/api/cart")).data.map(r => ({ ...r, quantity: Number(r.quantity) || 1, price: Number(r.price) || 0 }));
  const addToCart = (product, variant, quantity = 1) => api("/add-to-cart", {
    method: "POST",
    body: { productId: product.id, categoryId: product.categoryId, name: product.name, quantity, mg: variant.label,
            price: variant.price, image_url: product.image_url, variationId: variant.id },
  });
  const setQuantity = (id, quantity) => api(`/api/cart/${encodeURIComponent(id)}`, { method: "PUT", body: { quantity } });
  const removeItem = id => api("/remove-from-cart", { method: "DELETE", body: { id } });

  async function refreshCount() {
    const el = document.getElementById("cnt");
    if (!el) return;
    try { el.textContent = Number((await getJSON("/api/cart/count")).count) || 0; } catch { /* leave as is */ }
  }

  /* larger text and light/dark (same on every page) */
  function initChrome() {
    const root = document.documentElement, $ = s => document.querySelector(s);
    $("#lg").onclick = e => e.currentTarget.setAttribute("aria-pressed", root.classList.toggle("large"));
    $("#th").onclick = () => {
      const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme:dark)").matches;
      root.dataset.theme = dark ? "light" : "dark";
    };
  }

  return { api, h, money, catName, isRx, hue, pill, catalogue, shape, variantPrice, variantLabel,
           getCart, addToCart, setQuantity, removeItem, refreshCount, initChrome,loadCount,
           CATEGORY_IDS, SHIPPING_COST };
})();
