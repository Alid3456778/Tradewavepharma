/* xyz cart page: the pack lives on the server (carts table, tied to the sessionId cookie).
   Each cart row is one pack whose price is already the total for that pack; identical rows show as "n ×". */
(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const root = document.documentElement;

  /* Same rule as the old cart page: $29 shipping, free when the pack has a USA Premium (1) or UK Premium (11) item */
  const SHIPPING = 29, FREE_SHIPPING_CATEGORIES = [1, 11], MAX_PER_ITEM = 99;
  const HUE = { 1: 205, 11: 252, 2: 299, 3: 346, 4: 33, 5: 80, 6: 127, 7: 174, 8: 221, 9: 268, 10: 315 };
  const JSONH = { "Content-Type": "application/json" };

  /* h(tag, attrs, ...children): text always goes in as text, never as HTML */
  const h = (t, a = {}, ...k) => {
    const e = document.createElement(t);
    for (const [x, v] of Object.entries(a)) if (v != null && v !== false) e.setAttribute(x, v === true ? "" : v);
    e.append(...k.filter(c => c != null && c !== ""));
    return e;
  };
  const num = v => { const n = parseFloat(String(v == null ? "" : v).replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : 0; };
  const money = n => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
  const pill = hue => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 40 20"); s.style.setProperty("--h", hue); s.innerHTML = '<use href="#pill"/>'; return s; };

  /* larger text and light/dark */
  $("#lg").onclick = e => e.currentTarget.setAttribute("aria-pressed", root.classList.toggle("large"));
  $("#th").onclick = () => {
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme:dark)").matches;
    root.dataset.theme = dark ? "light" : "dark";
  };

  /* sub total and shipping lines go above the existing Total line */
  const subEl = h("span"), shipEl = h("span");
  $("#total").before(h("div", { class: "li" }, h("span", {}, "Sub total"), subEl), h("div", { class: "li" }, h("span", {}, "Shipping and handling"), shipEl));

  let rows = [], groups = [], busy = false, focusKey = "";

  /* rows of the same product + strength + pills + price become one line with a count */
  const group = rs => {
    const m = new Map();
    for (const r of rs) {
      const price = num(r.price), k = [r.product_id, r.mg, r.quantity, price].join("|");
      let g = m.get(k);
      if (!g) m.set(k, g = { key: k, row: r, price, ids: [] });
      g.ids.push(r.id);
    }
    return [...m.values()];
  };

  function render() {
    groups = group(rows);
    const sub = Math.round(rows.reduce((s, r) => s + num(r.price), 0) * 100) / 100;
    const shipping = rows.some(r => FREE_SHIPPING_CATEGORIES.includes(Number(r.category_id))) ? 0 : SHIPPING;

    $("#items").querySelectorAll(".li").forEach(e => e.remove());
    groups.forEach(g => {
      const r = g.row, n = g.ids.length;
      const detail = [r.mg ? r.mg + " MG" : "", num(r.quantity) > 1 ? r.quantity + " pills" : ""].filter(Boolean).join(" · ");
      $("#items").append(h("div", { class: "li" },
        h("span", {}, h("a", { href: "product_overview.html?product_ID=" + encodeURIComponent(r.product_id) }, r.name || "Product"),
          detail ? h("small", { style: "display:block;color:var(--mute);font-weight:400" }, detail) : null),
        h("span", { class: "q" },
          h("button", { type: "button", "data-k": "dn" + g.key, "aria-label": "One fewer " + (r.name || ""), disabled: busy }, "−"),
          h("b", {}, String(n)),
          h("button", { type: "button", "data-k": "up" + g.key, "aria-label": "One more " + (r.name || ""), disabled: busy || n >= MAX_PER_ITEM }, "+")),
        h("span", { class: "lt" }, money(g.price * n))));
    });
    $("#items .li button[data-k]") && $$("#items .li button[data-k]").forEach(b => {
      const g = groups.find(x => b.dataset.k.slice(2) === x.key);
      b.onclick = () => act(b.dataset.k.startsWith("up") ? () => post(g.row) : () => del(g.ids[g.ids.length - 1]), b.dataset.k);
    });

    subEl.textContent = money(sub);
    shipEl.textContent = shipping ? money(shipping) : "Free";
    $("#total").textContent = "Total " + money(sub + shipping);
    $("#cnt").textContent = rows.length;
    // $("#mini").replaceChildren(...Array.from({ length: 12 }, (_, i) => {
    //   const g = groups[i], b = h("button", { type: "button", "aria-label": g ? "Remove " + g.row.name : "Empty pocket", disabled: !g || busy }, h("div", { class: "pocket" }, g ? pill(HUE[g.row.category_id] ?? 210) : null));
    //   if (g) b.onclick = () => act(async () => { for (const id of g.ids) await del(id).catch(() => {}); }, "");
    //   return b;
    // }));
    $("#co").hidden = !rows.length;
    $("#empty").hidden = !!rows.length;
    if (focusKey && !busy) { const b = $$("[data-k]").find(x => x.dataset.k === focusKey); if (b && !b.disabled) b.focus(); focusKey = ""; }
  }

  async function reload() {
    const r = await fetch("/api/cart"), d = await r.json();
    if (!r.ok || !d.success) throw new Error("cart request failed");
    rows = (d.data || []).slice().sort((a, b) => Number(a.id) - Number(b.id));
    render();
  }
  const api = async (url, method, body) => {
    const r = await fetch(url, { method, headers: JSONH, credentials: "include", body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.success === false) throw new Error(d.message || "HTTP " + r.status);
  };
  /* "+" adds one more copy of the same pack; "−" removes one copy */
  const post = r => api("/add-to-cart", "POST", { productId: r.product_id, categoryId: r.category_id, name: r.name, quantity: r.quantity, mg: r.mg, price: num(r.price), image_url: r.image_url || null });
  const del = id => api("/remove-from-cart", "DELETE", { id });

  /* one change at a time; always reload from the server afterwards so the page shows what is really saved */
  async function act(fn, key) {
    if (busy) return;
    busy = true; focusKey = key || ""; render();
    try { await fn(); } catch (e) { console.error(e); }
    try { await reload(); } catch (e) { console.error(e); }
    busy = false; render();
  }

  reload().catch(e => {
    console.error(e);
    $("#co").hidden = true; $("#empty").hidden = false;
    $("#empty").querySelector("p").textContent = "We could not load your pack. Please refresh.";
  });
})();