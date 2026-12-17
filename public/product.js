/* xyz product page: loads the product from server.js. Clicking a pack button adds that pack to the cart. */
(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const root = document.documentElement;

  /* Leave blank when this page is served by the same Express app as server.js */
  const CONFIG = { API_URL: "" };

  const CATEGORIES = {
    1: "USA Premium",
    11: "UK Premium",
    2: "General Health",
    3: "Pain Relief",
    4: "Cardiac Care",
    5: "Mental Health",
    6: "Sexual Wellness",
    7: "Skincare",
    8: "Steroids",
    9: "Women’s Health",
    10: "Men’s Health",
  };
  const RX_CATEGORIES = ["mental health", "sexual wellness", "steroids"];
  const JSONH = { "Content-Type": "application/json" };

  /* h(tag, attrs, ...children): text always goes in as text, never as HTML */
  const h = (t, a = {}, ...k) => {
    const e = document.createElement(t);
    for (const [x, v] of Object.entries(a))
      if (v != null && v !== false) e.setAttribute(x, v === true ? "" : v);
    e.append(...k.filter((c) => c != null && c !== ""));
    return e;
  };
  /* prices are stored as text like "$225.60" or "$ 3.76 Per Pill": keep only the number */
  const num = (v) => {
    if (v == null || v === "") return null;
    const n =
      typeof v === "number"
        ? v
        : parseFloat(
            String(v)
              .replace(/,(?=\d{3}\b)/g, "")
              .replace(",", ".")
              .replace(/[^0-9.\-]/g, ""),
          );
    return isFinite(n) ? n : null;
  };
  const money = (n) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(n);
  const inStock = (v) => v === true || Number(v) > 0; // stocks column: 1 = in stock, 0 = out
  /* the stored price is the TOTAL for the pack (offer price if set). It is never multiplied. */
  const priceOf = (v) => {
    const o = num(v.offer_price);
    return o > 0 ? o : num(v.price_per_box);
  };

  /* larger text and light/dark */
  $("#lg").onclick = (e) =>
    e.currentTarget.setAttribute(
      "aria-pressed",
      root.classList.toggle("large"),
    );
  $("#th").onclick = () => {
    const dark = root.dataset.theme
      ? root.dataset.theme === "dark"
      : matchMedia("(prefers-color-scheme:dark)").matches;
    root.dataset.theme = dark ? "light" : "dark";
  };

  /* tabs: Overview / Usage / Safety */
  const tabs = $$('[role="tab"]');
  tabs.forEach(
    (tab) =>
      (tab.onclick = () => {
        tabs.forEach((t) => {
          t.setAttribute("aria-selected", t === tab);
          document.getElementById(t.getAttribute("aria-controls")).hidden =
            t !== tab;
        });
      }),
  );

  /* the quantity stepper / "Add to pack" row and the "More in" sample are not used: packs are added from the pack buttons */
  $(".buy")?.remove();
  $(".more")?.remove();
  $("#p-title").textContent = "Loading…";
  ["#p-cat", "#p-price"].forEach((s) => ($(s).textContent = ""));
  $(".crumbs span").textContent = "";

  const setCount = (n) => ($("#cnt").textContent = n);
  const refreshCount = async () => {
    try {
      setCount(
        Number(
          (await (await fetch(`${CONFIG.API_URL}/api/cart/count`)).json())
            .count,
        ) || 0,
      );
    } catch (e) {
      /* keep */
    }
  };
  refreshCount();

  /* fill one fact row; hide the whole row if the field is empty so we never show "undefined" */
  const fact = (id, value) => {
    const span = document.getElementById(id);
    if (!span) return;
    const block = span.closest("div");
    const empty = value == null || String(value).trim() === "";
    if (block) block.hidden = empty;
    if (!empty) {
      span.textContent = value;
      span.style.whiteSpace = "pre-line";
    }
  };

  /* POST /add-to-cart: same fields the old product page sent (quantity = pills, mg = strength, price = pack total) */
  async function addPack(p, v, price) {
    const r = await fetch(`${CONFIG.API_URL}/add-to-cart`, {
      method: "POST",
      headers: JSONH,
      credentials: "include",
      body: JSON.stringify({
        productId: p.product_id,
        categoryId: p.category_id,
        name: p.product_name,
        quantity: String(v.qty || v.unit_value || 0),
        mg: String(v.unit_value || ""),
        price,
        image_url: p.image_url || null,
      }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.success === false)
      throw new Error(d.message || "HTTP " + r.status);
  }

  /* one card per pack: pills, strength, price, and a Buy button that adds that pack */
  const renderVariants = (p, sets) => {
    const box = $("#variants");
    box.replaceChildren(
      ...sets.map(({ v, price }) => {
        const strength = [v.unit_value, v.unit_type].filter(Boolean).join(" ");
        const label =
          [v.qty ? v.qty + " pills" : "", strength]
            .filter(Boolean)
            .join(" · ") || "Pack";
        const was =
          num(v.offer_price) > 0 && num(v.price_per_box) > price
            ? num(v.price_per_box)
            : null;
        const buy = h(
          "button",
          {
            type: "button",
            class: "btn",
            style: "align-self:stretch;margin-top:.5rem",
          },
          "Buy",
        );
        buy.onclick = async () => {
          if (buy.disabled) return;
          buy.disabled = true;
          buy.textContent = "Adding…";
          try {
            await addPack(p, v, price);
            buy.textContent = "Added ✓";
            refreshCount();
          } catch (e) {
            console.error(e);
            buy.textContent = "Try again";
          }
          setTimeout(() => {
            buy.textContent = "Buy";
            buy.disabled = false;
          }, 1800);
        };
        return h(
          "div",
          {
            class: "vbtn",
            role: "group",
            "aria-label": `${label}, ${money(price)}`,
          },
          h("span", {}, label),
          h(
            "small",
            {},
            was ? h("s", {}, money(was)) : null,
            was ? " " : null,
            money(price),
          ),
          buy,
        );
      }),
    );
    box.hidden = !sets.length;
  };

  /* search: live suggestions. Pick one to open it; otherwise Enter submits the form to index.html?q=... as before. */
  const norm = (t) =>
    String(t)
      .toLowerCase()
      .replace(/[’‘`´]/g, "'")
      .trim();
  const form = $("form.search"),
    input = form.querySelector("input"),
    sug = h("ul", { id: "sug", role: "listbox", hidden: true });
  form.append(sug);
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-expanded", "false");
  input.setAttribute("aria-controls", "sug");
  let products = [],
    items = [],
    act = -1;
  fetch(`${CONFIG.API_URL}/products?categoryID=all`)
    .then((r) => r.json())
    .then((rows) => {
      if (Array.isArray(rows)) products = rows;
    })
    .catch(() => {});
  const go = (o) => {
    location.href = o.url;
  };
  input.addEventListener("input", () => {
    const v = norm(input.value);
    items = !v
      ? []
      : [
          ...Object.values(CATEGORIES)
            .filter((c) => norm(c).includes(v))
            .slice(0, 3)
            .map((c) => ({
              t: c,
              k: "Category",
              url: `index.html?cat=${encodeURIComponent(c)}#shop`,
            })),
          ...products
            .filter((r) =>
              norm(
                (r.product_name || "") + " " + (r.trade_names || ""),
              ).includes(v),
            )
            .slice(0, 5)
            .map((r) => ({
              t: r.product_name,
              k: "Product",
              url: `product_overview.html?product_ID=${encodeURIComponent(r.product_id)}`,
            })),
        ];
    act = -1;
    sug.replaceChildren(
      ...items.map((o) => {
        const li = h(
          "li",
          { role: "option" },
          h("span", {}, o.t),
          h("small", {}, o.k),
        );
        li.onmousedown = (e) => {
          e.preventDefault();
          go(o);
        };
        return li;
      }),
    );
    sug.hidden = !items.length;
    input.setAttribute("aria-expanded", String(!!items.length));
  });
  input.addEventListener("keydown", (e) => {
    const li = [...sug.children];
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && li.length) {
      e.preventDefault();
      act = (act + (e.key === "ArrowDown" ? 1 : -1) + li.length) % li.length;
      li.forEach((x, i) => x.setAttribute("aria-selected", String(i === act)));
    } else if (e.key === "Enter" && act >= 0) {
      e.preventDefault();
      go(items[act]);
    } else if (e.key === "Escape") sug.hidden = true;
  });
  input.addEventListener("blur", () =>
    setTimeout(() => {
      sug.hidden = true;
    }, 150),
  );

  /* reviews: GET /api/reviews/:id and POST /api/reviews (the server decides "verified") */
  const reviewsBlock = (p) => {
    document.head.append(
      h(
        "style",
        {},
        `
.rv{border-bottom:1px solid var(--line);padding:.9rem 0}.rv small{color:var(--mute);margin-left:.6rem}.rv .st{color:var(--sun);letter-spacing:.1em}
.rvf{display:grid;gap:1rem;max-width:36rem;margin-top:1.5rem}.rvf label{display:grid;gap:.3rem;font-weight:700}
.rvf input,.rvf select,.rvf textarea{min-height:3rem;border:2px solid var(--line);border-radius:14px;background:var(--surf);color:var(--ink);padding:.6rem 1rem;font:inherit;font-weight:400;width:100%}
.rvf .err{margin:0;font-weight:700;color:var(--warnink)}`,
      ),
    );
    const head = h("h2", {}, "Reviews"),
      list = h(
        "div",
        { "aria-live": "polite" },
        h("p", { class: "sub" }, "Loading reviews…"),
      );
    const err = h("p", { class: "err", role: "alert" }),
      ok = h("p", { class: "sub", role: "status", style: "margin:0" }),
      btn = h("button", { class: "btn", type: "submit" }, "Post review");
    const stars = (n) => {
      n = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
      return "★".repeat(n) + "☆".repeat(5 - n);
    };
    const load = async () => {
      try {
        const rs =
          (
            await (
              await fetch(
                `${CONFIG.API_URL}/api/reviews/${encodeURIComponent(p.product_id)}`,
              )
            ).json()
          ).reviews || [];
        const avg =
          rs.reduce((t, r) => t + (Number(r.rating) || 0), 0) /
          (rs.length || 1);
        head.textContent = rs.length
          ? `Reviews (${rs.length}) · ${avg.toFixed(1)} of 5`
          : "Reviews";
        list.replaceChildren(
          ...(rs.length
            ? rs.map((r) =>
                h(
                  "div",
                  { class: "rv" },
                  h(
                    "b",
                    {},
                    h(
                      "span",
                      {
                        class: "st",
                        role: "img",
                        "aria-label": r.rating + " out of 5",
                      },
                      stars(r.rating),
                    ),
                    " " + (r.name || ""),
                  ),
                  r.verified ? h("small", {}, "Verified purchase") : null,
                  r.created_at
                    ? h(
                        "small",
                        {},
                        new Date(r.created_at).toLocaleDateString("en-US"),
                      )
                    : null,
                  h(
                    "p",
                    { style: "white-space:pre-line;margin:.4rem 0 0" },
                    r.review_text,
                  ),
                ),
              )
            : [
                h(
                  "p",
                  { class: "sub" },
                  "No reviews yet. Be the first to write one.",
                ),
              ]),
        );
      } catch (e) {
        list.replaceChildren(
          h("p", { class: "sub" }, "We could not load reviews."),
        );
      }
    };
    const field = (l, n, ty, ac) =>
      h(
        "label",
        {},
        l,
        h("input", { name: n, type: ty, autocomplete: ac, required: true }),
      );
    const form = h(
      "form",
      { class: "rvf" },
      field("Your name", "name", "text", "name"),
      field("Email (never shown)", "email", "email", "email"),
      h(
        "label",
        {},
        "Rating",
        h(
          "select",
          { name: "rating", required: true },
          h("option", { value: "" }, "Choose…"),
          ...[5, 4, 3, 2, 1].map((n) =>
            h(
              "option",
              { value: String(n) },
              n +
                " – " +
                ["", "Poor", "Fair", "Good", "Very good", "Excellent"][n],
            ),
          ),
        ),
      ),
      h(
        "label",
        {},
        "Your review",
        h("textarea", { name: "review_text", rows: "4", required: true }),
      ),
      err,
      ok,
      btn,
    );
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (btn.disabled) return;
      err.textContent = ok.textContent = "";
      const f = Object.fromEntries(new FormData(form)),
        name = f.name.trim(),
        text = f.review_text.trim();
      if (!name || !text) {
        err.textContent = "Please fill in every field.";
        return;
      }
      btn.disabled = true;
      try {
        const r = await fetch(`${CONFIG.API_URL}/api/reviews`, {
          method: "POST",
          headers: JSONH,
          body: JSON.stringify({
            product_id: p.product_id,
            name,
            email: f.email.trim(),
            rating: Number(f.rating),
            review_text: text,
          }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d.success === false)
          throw new Error(d.message || "HTTP " + r.status);
        form.reset();
        ok.textContent = d.verified
          ? "Thank you. Your review is posted as a verified purchase."
          : "Thank you. Your review is posted.";
        load();
      } catch (x) {
        err.textContent = "We could not post your review. Please try again.";
      }
      btn.disabled = false;
    };
    load();
    return h("div", { class: "more" }, head, list, form);
  };

  const render = (data) => {
    const p = data.product;
    const cat = CATEGORIES[p.category_id] || "";
    document.title = `${p.product_name || "Product"} | xyz pharmacy`;
    $("#p-title").textContent = p.product_name || "Product";
    $("#p-trade").hidden = !p.trade_names;
    if (p.trade_names)
      $("#p-trade").textContent = "Also sold as: " + p.trade_names;
    $("#p-cat").textContent = cat;
    $("#p-rx").hidden = !RX_CATEGORIES.includes(cat.toLowerCase());
    const crumb = $$(".crumbs a")[1];
    if (crumb) {
      crumb.textContent = cat || "All products";
      crumb.href = cat
        ? `index.html?cat=${encodeURIComponent(cat)}#shop`
        : "index.html#shop";
    }
    $(".crumbs span").textContent = p.product_name || "";

    fact("f-desc", p.product_description);
    fact("f-ingredients", p.ingredients);
    fact("f-manufacturer", p.manufacturer);
    fact("f-packaging", p.packaging);
    fact("f-usage", p.usage_instructions);
    fact("f-interaction", p.drug_interaction);
    fact("f-storage", p.storage);
    fact("f-side", p.side_effects);
    fact("f-safety", p.safety);
    fact("f-withdrawal", p.withdrawal_symptoms);
    fact("f-abuse", p.drug_abuse);

    if (p.image_url) {
      const pocket = document.querySelector("#big .pocket");
      pocket.replaceChildren(
        h("img", {
          src: p.image_url,
          alt: p.product_name || "",
          style: "width:100%;height:100%;object-fit:cover;",
        }),
      );
    }

    /* stock and prices: only in-stock products with a price can be bought */
    const sets = (data.variants || [])
      .map((v) => ({ v, price: priceOf(v) }))
      .filter((x) => x.price > 0)
      .sort((a, b) => Number(a.v.unit_value || 0) - Number(b.v.unit_value || 0));
      console.log("How variant show",sets);
    const priceEl = $("#p-price");
    if (!inStock(p.stocks)) {
      $("#variants").hidden = true;
      priceEl.textContent = "Out of stock";
    } else if (!sets.length) {
      $("#variants").hidden = true;
      priceEl.textContent = "Prices are not available right now.";
    } else {
      renderVariants(p, sets);
      // priceEl.textContent = (sets.length > 1 ? "From " : "") + money(Math.min(...sets.map(x => x.price)));
    }
    $("main .wrap").append(reviewsBlock(p));
  };

  const fail = (msg) => {
    document.title = "Product | xyz pharmacy";
    $("main .wrap").replaceChildren(
      h(
        "div",
        { style: "text-align:center;padding:4rem 1rem" },
        h("h1", {}, msg),
        h(
          "p",
          {},
          h("a", { class: "btn", href: "index.html#shop" }, "Back to shop"),
        ),
      ),
    );
  };

  const load = async () => {
    const id = new URLSearchParams(location.search).get("product_ID");
    if (!id) return fail("Product not found");
    try {
      const res = await fetch(
        `${CONFIG.API_URL}/api/product?product_ID=${encodeURIComponent(id)}`,
      );
      if (res.status === 404 || res.status === 400)
        return fail("Product not found");
      if (!res.ok) throw new Error("request failed: " + res.status);
      const data = await res.json();
      if (!data || !data.product) return fail("Product not found");
      render(data);
    } catch (err) {
      console.error("Could not load product:", err);
      fail("We could not load this product");
    }
  };
  load();
})();
