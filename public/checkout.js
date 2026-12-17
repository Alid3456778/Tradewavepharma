/* xyz checkout page: shows the server-side pack and sends the order to /api/checkout */
(async () => {
  const X = window.XYZ,
    h = X.h;
  const $ = (s) => document.querySelector(s);
  X.initChrome();

  let rows = [];
  try {
    rows = await X.getCart();
  } catch (e) {
    console.error(e);
  }
  if (!rows.length) {
    location.replace("cart.html");
    return;
  }

  /* summary from the pack */
  const needsRx = rows.some((r) => X.isRx(X.catName(r.category_id)));
  const subtotal = rows.reduce((s, r) => s + r.price, 0);
  const shipping = X.SHIPPING_COST;
  const total = subtotal;
  const list = $("#sumlist");
  list.replaceChildren(
    ...rows.map((r) =>
      h(
        "div",
        { class: "li" },
        h(
          "span",
          {},
          `${r.quantity} × ${r.name}${r.mg ? " (" + r.mg + ")" : ""}`,
        ),
        h("span", {}, X.money(r.price)),
      ),
    ),
  );
  $("#sumtotal").textContent =
    "Total " +
    X.money(total) +
    (shipping ? ` (incl. ${X.money(shipping)} delivery)` : "");
  $("#cnt").textContent = rows.length;
  // $("#summini").replaceChildren(
  //   ...Array.from({ length: 12 }, (_, i) => {
  //     const d = h("div", { class: "pocket" });
  //     if (rows[i]) d.innerHTML = X.pill(X.hue(rows[i].category_id));
  //     return d;
  //   }),
  // );

  /* prescription checkbox: shown (and required) only when the pack has a prescription item */
  $("#rxbox").hidden = $("#rxnote").hidden = !needsRx;
  $("#rxbox input").required = needsRx;

  /* place order */
  const form = $("#form"),
    err = $("#err"),
    btn = form.querySelector("button[type=submit]");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    err.textContent = "";
    const f = form.elements;
    const parts = f.name.value.trim().split(/\s+/);
    const payload = {
      firstName: parts[0],
      lastName: parts.slice(1).join(" ") || "-",
      phone: f.phone.value.trim(),
      email: f.email.value.trim(),
      country: f.country.value.trim(),
      billingStreetAddress: f.address.value.trim(),
      billingCity: f.city.value.trim(),
      billingState: f.state.value.trim(),
      billingZip: f.postcode.value.trim(),
      /* the server re-reads the pack and recalculates the total; these are only a fallback */
      cartItems: rows.map((r) => ({
        product_id: r.product_id,
        name: r.name,
        mg: r.mg,
        quantity: r.quantity,
        price: r.price,
      })),
      shippingCost: shipping,
      totalCost: total,
    };
    btn.disabled = true;
    try {
      const res = await X.api("/api/checkout", {
        method: "POST",
        body: payload,
      });
      $("#thanks").textContent = "Thank you, " + parts[0];
      $("#orderno").textContent = res.orderId
        ? "Order number: " + res.orderId
        : "";
      $("#co").hidden = true;
      $("#done").hidden = false;
      $("#cnt").textContent = 0;
      scrollTo({ top: 0 });
    } catch (ex) {
      console.error(ex);
      err.textContent = "We could not place your order: " + ex.message;
      btn.disabled = false;
    }
  });
})();
