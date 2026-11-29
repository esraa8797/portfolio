/* WhatsApp Orders engine: turns an Egyptian-Arabic chat message into a structured order
   for a small shop. Rules, not a model, so every reading can be explained and tested.
   When something is ambiguous it asks the customer one question instead of guessing. */
(function (root) {
  "use strict";

  /* Fictional neighbourhood grocery. unit = how it's sold; step = smallest amount. */
  const MENU = [
    { id: "bread", name: "عيش بلدي", unit: "رغيف", price: 1, syn: ["عيش", "رغيف", "ارغفه", "عيش بلدي"], step: 1 },
    { id: "milk", name: "لبن", unit: "لتر", price: 42, syn: ["لبن", "لتر لبن", "حليب"], step: 1 },
    { id: "eggs", name: "بيض", unit: "طبق", price: 175, syn: ["بيض", "طبق بيض", "بيضات", "بيضه"], step: 1, alt: { re: /بيض(ه|ات)(\s|$)/, per: 1 / 30 } },
    { id: "romi", name: "جبنة رومي", unit: "كيلو", price: 380, syn: ["جبنه رومي", "رومي"], step: 0.125 },
    { id: "white", name: "جبنة بيضا", unit: "كيلو", price: 160, syn: ["جبنه بيضا", "جبنه بيضاء", "جبنه دمياطي", "دمياطي"], step: 0.25 },
    { id: "sugar", name: "سكر", unit: "كيلو", price: 38, syn: ["سكر"], step: 1 },
    { id: "rice", name: "رز", unit: "كيلو", price: 34, syn: ["رز", "ارز"], step: 1 },
    { id: "oil", name: "زيت", unit: "لتر", price: 95, syn: ["زيت", "ازازه زيت"], step: 1 },
    { id: "tea", name: "شاي", unit: "علبة", price: 60, syn: ["شاي", "علبه شاي"], step: 1 }
  ];
  /* Words that point at more than one product: ask, don't pick. */
  const AMBIG = { "جبنه": ["romi", "white"] };

  const NUM = { "واحد": 1, "واحده": 1, "اتنين": 2, "اثنين": 2, "اتنين": 2, "تلاته": 3, "ثلاثه": 3, "اربعه": 4, "خمسه": 5, "سته": 6, "سبعه": 7, "تمانيه": 8, "تسعه": 9, "عشره": 10, "عشرين": 20, "تلاتين": 30 };
  const FRAC = { "نص": 0.5, "ربع": 0.25, "تمن": 0.125 };
  const UNITS = ["كيلو", "لتر", "طبق", "علبه", "رغيف", "ازازه", "كيس"];

  /* Arabic normalisation: digits, hamza forms, ta marbuta, alef maqsura, tashkeel, tatweel. */
  function norm(s) {
    return String(s || "")
      .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
      .replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
      .replace(/[،؛]/g, ",").toLowerCase();
  }

  /* Dual form: "كيلوين" = 2 كيلو, "طبقين" = 2 طبق, "علبتين" = 2 علبه. */
  function dual(word) {
    for (const u of UNITS) {
      const stem = u.replace(/ه$/, "ت");
      if (word === u + "ين" || word === stem + "ين") return u;
    }
    return null;
  }

  function quantityOf(seg) {
    const w = seg.split(/\s+/);
    let q = null, unit = null, why = [];
    const num = seg.match(/(\d+(?:\.\d+)?)/);
    if (num) { q = parseFloat(num[1]); why.push(`number ${num[1]}`); }
    for (const t of w) {
      if (q == null && NUM[t] != null) { q = NUM[t]; why.push(`"${t}" = ${q}`); }
      const d = dual(t); if (d) { q = 2; unit = d; why.push(`"${t}" = 2 ${d}`); }
      if (UNITS.includes(t)) unit = unit || t;
    }
    // Fractions: "نص كيلو" = 0.5, "كيلو ونص" = 1.5, "ربع" = 0.25
    const f = Object.keys(FRAC).find((k) => new RegExp(`(^|\\s|و)${k}(\\s|$)`).test(seg));
    if (f) {
      const plus = new RegExp(`و${f}(\\s|$)`).test(seg);
      if (plus) { q = (q == null ? 1 : q) + FRAC[f]; why.push(`"و${f}" adds ${FRAC[f]}`); }
      else if (q == null) { q = FRAC[f]; why.push(`"${f}" = ${FRAC[f]}`); }
    }
    return { q, unit, why };
  }

  function findItem(seg) {
    const hits = [];
    MENU.forEach((m) => m.syn.forEach((s) => { const k = norm(s); if (new RegExp(`(^|\\s|ب)${k}(\\s|$)`).test(seg)) hits.push({ m, k }); }));
    if (hits.length) { hits.sort((a, b) => b.k.length - a.k.length); return { item: hits[0].m, word: hits[0].k }; }
    for (const [w, ids] of Object.entries(AMBIG)) if (new RegExp(`(^|\\s|ب)${w}(\\s|$)`).test(seg)) return { ambiguous: w, options: ids.map((id) => MENU.find((m) => m.id === id)) };
    return null;
  }

  function parse(text) {
    const raw = String(text || "");
    const n = norm(raw);
    const phone = (n.replace(/[\s-]/g, "").match(/(?:\+?20)?(01[0125]\d{8})/) || [])[1] || null;
    const addrM = n.match(/(?:العنوان|عنواني|عنوان)\s*[:-]?\s*([^\n]+)/) || n.match(/((?:شارع|ش\.|عماره|عمارة|برج)[^\n]+)/);
    const address = addrM ? addrM[1].replace(/\s*(?:و\s*)?(?:رقمي|موبايل|تليفون)?\s*(?:\+?20)?01\d[\d\s-]{8,}/, "").trim() : null;
    const timeM = n.match(/(?:الساعه|ع الساعه|علي الساعه)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(الصبح|الضهر|العصر|بالليل|مساء|صباحا)?/) || n.match(/(بعد العصر|بعد الضهر|بالليل|الصبح بدري|دلوقتي|حالا|بسرعه)/);
    const when = timeM ? timeM[0].trim() : null;

    // Split into item segments. Keep "كيلو ونص" together: only split on و when a new item follows.
    const body = n.replace(/(?:العنوان|عنواني|عنوان)[\s\S]*$/, "").replace(/(?:\+?20)?01\d[\d\s-]{8,}/g, " ");
    const parts = body.split(/[\n,+]|\s(?=\d+\s+(?:كيلو|لتر|طبق|علب|رغيف|ازاز|كيس))|\s(?:و)(?!(?:نص|ربع|تمن)(?!\s+(?:كيلو|لتر))(?:\s|$))(?=\s*(?:\d|واحد|اتنين|تلات|اربع|خمس|ست|سبع|تمان|تسع|عشر|نص|ربع|كيلو|لتر|طبق|علب|[اء-ي]{2,}\s))/).map((s) => s.trim()).filter(Boolean);

    const items = [], questions = [], unknown = [], log = [];
    parts.forEach((seg) => {
      const s = " " + seg.replace(/^و\s*/, "") + " ";
      const found = findItem(s);
      if (!found) {
        const FILLER = ["عايز", "عاوز", "عايزه", "عاوزه", "ممكن", "لو سمحت", "من فضلك", "ابعتلي", "ابعت", "هات", "محتاج", "يا", "عم", "حاج", "سلام", "السلام عليكم", "ازيك", "شكرا", "تمام", "بس", "كمان", "لو", "معاك", "الطلب", "اوردر", "ابعتوا"];
        let content = " " + s.trim() + " ";
        FILLER.sort((a, b) => b.length - a.length).forEach((w) => { content = content.replace(new RegExp(`(^|\\s)${w}(?=\\s|$)`, "g"), " "); });
        content = content.replace(/\s+/g, " ").trim();
        if (content && !/^\d+$/.test(content) && content.length > 2) unknown.push(content);
        return;
      }
      if (found.ambiguous) {
        questions.push({ kind: "which", word: found.ambiguous, options: found.options.map((o) => o.name), seg: seg.trim() });
        log.push(`"${found.ambiguous}" could be ${found.options.map((o) => o.name).join(" or ")}. Asking`);
        return;
      }
      const it = found.item;
      let { q, unit, why } = quantityOf(s);
      // "تلات بيضات" style: count of pieces converts to the selling unit.
      if (it.alt && it.alt.re.test(s) && q != null && !/طبق/.test(s)) { log.push(`${q} single eggs = ${q}/30 of a طبق`); q = +(q * it.alt.per).toFixed(3); unit = it.unit; }
      if (q == null) {
        if (it.unit === "رغيف") { questions.push({ kind: "howmany", item: it.name, unit: it.unit, seg: seg.trim() }); log.push(`${it.name}: no quantity. Asking`); return; }
        q = 1; why.push("no number, assumed 1 " + it.unit);
      }
      if (unit && unit !== it.unit && !(it.unit === "لتر" && unit === "ازازه")) log.push(`${it.name}: said "${unit}", sold by ${it.unit}. Kept the number`);
      const ex = items.find((x) => x.id === it.id);
      if (ex) ex.qty += q; else items.push({ id: it.id, name: it.name, unit: it.unit, price: it.price, qty: q, assumed: why.some((w) => /assumed/.test(w)) });
      log.push(`${it.name}: ${q} ${it.unit} (${why.join(", ") || "found"})`);
    });

    if (!address) questions.push({ kind: "address" });
    const total = items.reduce((s, i) => s + i.qty * i.price, 0);
    return { items, questions, unknown, phone, address, when, total: Math.round(total * 100) / 100, log, ready: items.length > 0 && !questions.length };
  }

  const fmtQty = (q) => q === 0.5 ? "نص" : q === 0.25 ? "ربع" : q === 0.125 ? "تمن" : q === 1.5 ? "واحد ونص" : String(+q.toFixed(3));

  /* The reply the shop sends back, in Egyptian Arabic. */
  function reply(o) {
    const lines = [];
    if (!o.items.length && !o.questions.length) return "أهلاً بيك! ابعتلي الطلب وأنا أجهزهولك 🙏";
    if (o.items.length) {
      lines.push("تمام، الطلب:");
      o.items.forEach((i) => lines.push(`• ${fmtQty(i.qty)} ${i.unit} ${i.name}${i.assumed ? " (افترضت واحد)" : ""}: ${Math.round(i.qty * i.price * 100) / 100} ج`));
      lines.push(`الإجمالي: ${o.total} ج + التوصيل 15 ج`);
    }
    if (o.unknown.length) lines.push(`للأسف "${o.unknown.join("، ")}" مش عندنا حالياً.`);
    o.questions.forEach((q) => {
      if (q.kind === "which") lines.push(`${q.word === "جبنه" ? "الجبنة" : q.word}: ${q.options.join(" ولا ")}؟ وكام؟`);
      if (q.kind === "howmany") lines.push(`${q.item}: كام ${q.unit}؟`);
      if (q.kind === "address") lines.push("ابعتلي العنوان بالتفصيل (الشارع، العمارة، الدور) لو سمحت.");
    });
    if (o.ready) lines.push(o.when ? `هيوصلك ${o.when}. أأكد؟` : "أأكد الطلب؟");
    return lines.join("\n");
  }

  const api = { MENU, norm, parse, reply, quantityOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Orders = api;
})(typeof window !== "undefined" ? window : globalThis);
