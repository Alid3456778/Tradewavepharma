/* xyz index page: interface behaviour + data from server.js (products, stock, reviews, pack count) */
(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const root = document.documentElement;
  const norm = (s) =>
    s
      .toLowerCase()
      .replace(/[’‘`´]/g, "'")
      .trim();
  const RX = ["mental health", "sexual wellness", "steroids"];

  /* ---- data ---- */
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
  const inStock = (v) => v === true || Number(v) > 0; // stocks column: 1 = in stock, 0 = out
  const getJSON = async (u) => {
    const r = await fetch(u);
    if (!r.ok) throw new Error(u + " " + r.status);
    return r.json();
  };
  /* h(tag, attrs, ...children): text always goes in as text, never as HTML */
  const h = (t, a = {}, ...k) => {
    const e = document.createElement(t);
    for (const [x, v] of Object.entries(a))
      if (v != null && v !== false) e.setAttribute(x, v === true ? "" : v);
    e.append(...k.filter((c) => c != null && c !== ""));
    return e;
  };
  const hue = {}; // pill colour per category, read from the category pockets
  $$("a.pk[data-cat]").forEach(
    (a) =>
      (hue[a.dataset.cat] = a
        .querySelector("svg")
        .style.getPropertyValue("--h")),
  );
  document.head.append(
    h(
      "style",
      {},
      `
.stk{display:inline-block;font-weight:700;font-size:.9rem;border-radius:999px;padding:.1rem .8rem;background:var(--foil);color:var(--ink)}
.stk.no{background:var(--warn);color:var(--warnink)}
.pr.out{opacity:.75}
a.add{text-decoration:none;display:inline-flex;align-items:center;min-height:2.75rem}
.rvs{display:grid;grid-template-columns:repeat(auto-fill,minmax(16rem,1fr));gap:1rem}
.rv{background:var(--surf);border-radius:24px;padding:1.2rem 1.3rem;box-shadow:0 2px 0 var(--line)}
.rv .st{color:var(--sun);font-size:1.2rem;letter-spacing:.1em}
.rv p{margin:.5rem 0;white-space:pre-line;display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical;overflow:hidden}
.rv small{color:var(--mute);display:block}`,
    ),
  );

  /* grid: show a loading line now so the sample cards in the HTML never show */
  const grid = $("#grid");
  const note = (t) =>
    h("div", { class: "state", style: "grid-column:1/-1" }, t);
  grid.replaceChildren(note("Loading products…"));

  function cardOf(p) {
    const cat = CATEGORIES[p.category_id] || "Category " + p.category_id,
      name = p.product_name || "",
      ok = inStock(p.stocks);
    const url =
      "product_overview.html?product_ID=" + encodeURIComponent(p.product_id);
    const pill = () => {
      const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      s.setAttribute("viewBox", "0 0 40 20");
      s.style.setProperty("--h", hue[cat] || "210");
      s.innerHTML = '<use href="#pill"/>';
      return s;
    };
    const pic = p.image_url
      ? h("img", { src: p.image_url, alt: "", loading: "lazy" })
      : pill();
    if (p.image_url)
      pic.addEventListener("error", () => pic.replaceWith(pill()));
    const art = h(
      "article",
      {
        class: "pr" + (ok ? "" : " out"),
        "data-cat": cat,
        "data-s": name + " " + (p.trade_names || ""),
      },
      ok
        ? h("a", { class: "win", href: url, "aria-label": "View " + name }, pic)
        : h("span", { class: "win" }, pic),
      h(
        "div",
        { class: "tx" },
        h("h3", {}, ok ? h("a", { href: url }, name) : name),
        h("small", {}, cat),
        p.trade_names ? h("small", {}, p.trade_names) : null,
        h(
          "div",
          { class: "row" },
          h(
            "span",
            { class: "stk" + (ok ? "" : " no") },
            ok ? "In stock" : "Out of stock",
          ),
          ok ? h("a", { class: "add", href: url }, "More info") : null,
        ),
      ),
    );
    return art;
  }

  /* products: GET /products?categoryID=all, in-stock first */
  let cards = [],
    names = [];
  async function loadProducts() {
    try {
      const rows = await getJSON("/products?categoryID=all");
      if (!Array.isArray(rows)) throw new Error("bad data");
      rows.sort((a, b) => inStock(b.stocks) - inStock(a.stocks));
      grid.replaceChildren(...rows.map(cardOf));
      cards = $$(".pr");
      names = [...new Set($$(".pr h3").map((x) => x.textContent))];
    } catch (e) {
      console.error(e);
      grid.replaceChildren(
        h(
          "div",
          { class: "state", style: "grid-column:1/-1" },
          "We could not load the products. ",
          h(
            "a",
            { href: "", style: "color:inherit;font-weight:700" },
            "Try again",
          ),
        ),
      );
      throw e;
    }
  }

  /* reviews: GET /api/reviews (latest good reviews). The section only appears if there are some. */
  async function loadReviews() {
    try {
      const rs = ((await getJSON("/api/reviews")).reviews || []).filter(
        (r) => r.verified,
      );

      if (!rs.length) return;

      const stars = (n) => {
        n = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
        return h(
          "span",
          { class: "st", role: "img", "aria-label": n + " out of 5 stars" },
          "★".repeat(n) + "☆".repeat(5 - n),
        );
      };

      $("#shop").after(
        h(
          "section",
          { id: "reviews" },
          h(
            "div",
            { class: "wrap" },
            h("h2", {}, "What customers say"),
            h("p", { class: "sub" }, "Recent reviews from our customers."),
            h(
              "div",
              { class: "rvs" },
              ...rs.map((r) =>
                h(
                  "div",
                  { class: "rv" },
                  stars(r.rating),
                  h("p", {}, r.review_text || ""),
                  h("b", {}, r.name || "Customer"),
                  r.verified ? h("small", {}, "Verified purchase") : null,
                ),
              ),
            ),
          ),
        ),
      );
    } catch (e) {
      console.error(e);
    }
  }

  /* pack count in the header comes from the server cart */
  async function loadCount() {
    try {
      $("#cnt").textContent =
        Number((await getJSON("/api/cart/count")).count) || 0;
    } catch (e) {
      /* keep 0 */
    }
  }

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

  /* carousel: dots, autoplay, pauses on hover and focus, no autoplay with reduced motion */
  const slides = $$(".slide"),
    dots = $$("#dots button");
  let cur = 0,
    paused = false;
  const show = (i) => {
    cur = (i + slides.length) % slides.length;
    slides.forEach((s, k) => s.classList.toggle("on", k === cur));
    dots.forEach((d, k) => d.setAttribute("aria-current", String(k === cur)));
  };
  dots.forEach((d, i) => (d.onclick = () => show(i)));
  const car = $("#car");
  ["mouseenter", "focusin"].forEach((t) =>
    car.addEventListener(t, () => (paused = true)),
  );
  ["mouseleave", "focusout"].forEach((t) =>
    car.addEventListener(t, () => (paused = false)),
  );
  if (!matchMedia("(prefers-reduced-motion:reduce)").matches)
    setInterval(() => {
      if (!paused) show(cur + 1);
    }, 6000);

  /* category and search filtering */
  let cat = "",
    q = "";
  function apply() {
    let n = 0;
    cards.forEach((c) => {
      const ok =
        (!cat || norm(c.dataset.cat) === norm(cat)) &&
        (!q || norm(c.dataset.s + " " + c.dataset.cat).includes(norm(q)));
      c.hidden = !ok;
      if (ok) n++;
    });
    $("#st").textContent = q ? `Results for “${q}”` : cat || "All products";
    $("#sc").textContent = `${n} product${n === 1 ? "" : "s"}`;
    $("#rx").hidden = !RX.includes(norm(cat));
    $("#empty").hidden = n > 0;
    $$("nav a[data-cat]").forEach((a) =>
      a.setAttribute("aria-current", String(!q && a.dataset.cat === cat)),
    );
  }
  const open = (c, text = "") => {
    cat = c;
    q = text;
    $("#q").value = text;
    apply();
    $("#shop").scrollIntoView();
  };

  $$("a[data-cat]").forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      if (a.classList.contains("pk")) {
        /* blister pocket pops, then opens */
        a.classList.add("pop");
        setTimeout(() => {
          a.classList.remove("pop");
          open(a.dataset.cat);
        }, 520);
      } else open(a.dataset.cat);
    }),
  );

  /* search with live suggestions */
  const input = $("#q"),
    sug = $("#sug");
  const cats = $$("nav.cats a[data-cat]")
    .map((a) => a.dataset.cat)
    .filter(Boolean);
  let items = [],
    act = -1;
  input.addEventListener("input", () => {
    const v = norm(input.value);
    items = v
      ? [
          ...cats
            .filter((c) => norm(c).includes(v))
            .slice(0, 3)
            .map((c) => ({ t: c, k: "Category", cat: c })),
          ...names
            .filter((n) => norm(n).includes(v))
            .slice(0, 5)
            .map((n) => ({ t: n, k: "Product" })),
        ]
      : [];
    act = -1;
    sug.replaceChildren(
      ...items.map((o) => {
        const li = document.createElement("li");
        li.setAttribute("role", "option");
        li.innerHTML = "<span></span><small></small>";
        li.firstChild.textContent = o.t;
        li.lastChild.textContent = o.k;
        li.onmousedown = (e) => {
          e.preventDefault();
          sug.hidden = true;
          o.cat ? open(o.cat) : open("", o.t);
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
      li[act].onmousedown(e);
    } else if (e.key === "Escape") sug.hidden = true;
  });
  input.addEventListener("blur", () =>
    setTimeout(() => (sug.hidden = true), 150),
  );
  $("#sf").addEventListener("submit", (e) => {
    e.preventDefault();
    sug.hidden = true;
    open("", input.value);
  });

  /* open a category or search passed in the link, like index.html?cat=Skincare */
  const params = new URLSearchParams(location.search);
  cat = params.get("cat") || "";
  q = params.get("q") || "";
  input.value = q;
  loadProducts()
    .then(() => {
      apply();
      if (location.hash === "#shop") $("#shop").scrollIntoView();
    })
    .catch(() => {});
  loadReviews();
  loadCount();
})();
