/* LedgerLens engine: parse a messy bank statement, categorise each line, and find
   recurring charges, duplicates and unusual spends. Every label carries a confidence and
   a reason; lines it can't place go to "Needs you" instead of being guessed. */
(function (root) {
  "use strict";

  const CATS = {
    food: "Food & delivery", groceries: "Groceries", transport: "Transport", bills: "Bills & telecom",
    subs: "Subscriptions", shopping: "Shopping", health: "Health", transfer: "Transfers out",
    cash: "Cash withdrawal", income: "Income", fees: "Bank fees", unknown: "Needs you"
  };

  /* Merchant rules. Strong = the name alone decides. Weak = a hint, needs a second signal. */
  const RULES = [
    { c: "food", strong: ["talabat", "elmenus", "mrsool", "breadfast", "mcdonald", "kfc", "kfc", "starbucks", "costa", "cilantro", "buffalo burger", "pizza hut", "domino"], weak: ["cafe", "restaurant", "kitchen", "burger", "pizza"] },
    { c: "groceries", strong: ["carrefour", "spinneys", "metro market", "seoudi", "kazyon", "hyperone", "gourmet", "rabbit"], weak: ["market", "mart", "supermarket"] },
    { c: "transport", strong: ["uber", "careem", "indriver", "swvl", "didi", "wataniya", "total energies", "mobil", "chillout", "parking"], weak: ["fuel", "petrol", "taxi"] },
    { c: "bills", strong: ["vodafone", "orange", "etisalat", "e& ", "we telecom", "telecom egypt", "electricity", "natural gas", "water co", "fawry bill"], weak: ["bill", "recharge", "internet"] },
    { c: "subs", strong: ["netflix", "spotify", "shahid", "anghami", "youtube premium", "apple.com/bill", "icloud", "google one", "chatgpt", "openai", "claude.ai", "anthropic", "canva", "figma", "notion", "adobe", "linkedin premium", "osn"], weak: ["subscription", "monthly plan"] },
    { c: "shopping", strong: ["amazon", "noon", "jumia", "ikea", "h&m", "zara", "defacto", "lc waikiki", "shein"], weak: ["store", "shop", "mall"] },
    { c: "health", strong: ["seif pharmacy", "el ezaby", "19011", "vezeeta", "pharmacy", "clinic", "hospital", "lab "], weak: ["med", "care"] },
    { c: "transfer", strong: ["instapay", "transfer to", "trf to", "vodafone cash", "wallet transfer"], weak: ["transfer", "trf"] },
    { c: "cash", strong: ["atm withdrawal", "cash withdrawal", "atm "], weak: ["atm"] },
    { c: "fees", strong: ["annual fee", "service charge", "sms fee", "card fee", "commission"], weak: ["fee", "charge"] },
    { c: "income", strong: ["salary", "payroll", "gumroad payout", "upwork", "payoneer", "transfer from", "trf from", "refund"], weak: ["deposit", "credit"] }
  ];

  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const AR_DIGITS = /[٠-٩]/g;
  const toWestern = (s) => String(s).replace(AR_DIGITS, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d));

  function parseDate(s) {
    s = toWestern(s).trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/); // day first, as Egyptian banks print it
    if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
    m = s.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[a-z]*[\s-](\d{2,4})/);
    if (m && MONTHS[m[2].toLowerCase()]) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return `${y}-${String(MONTHS[m[2].toLowerCase()]).padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
    return null;
  }
  function parseAmount(s) {
    if (s == null) return null;
    let t = toWestern(s).trim();
    if (!t) return null;
    const neg = /^\(.*\)$/.test(t) || /^-/.test(t) || /\bdr\b|debit/i.test(t);
    const cr = /\bcr\b|credit/i.test(t);
    t = t.replace(/[^\d.,]/g, "");
    if (!t) return null;
    if (/,\d{1,2}$/.test(t) && t.lastIndexOf(",") > t.lastIndexOf(".")) t = t.replace(/\./g, "").replace(",", "."); // 1.250,50
    else t = t.replace(/,/g, "");
    const n = parseFloat(t);
    if (isNaN(n)) return null;
    return cr ? n : neg ? -n : n;
  }
  function splitCSV(line) {
    const out = []; let cur = "", q = false;
    for (const ch of line) {
      if (ch === '"') q = !q;
      else if ((ch === "," || ch === ";" || ch === "\t") && !q) { out.push(cur); cur = ""; }
      else cur += ch;
    }
    out.push(cur);
    return out.map((s) => s.trim());
  }

  /* Accepts CSV with a header (date/description/amount or debit+credit), or loose lines
     like "12/11/2026  TALABAT CAIRO  -245.00". Lines it can't read are returned, not dropped. */
  function parse(text) {
    const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const rows = [], skipped = [];
    if (!lines.length) return { rows, skipped };
    const head = splitCSV(lines[0]).map((h) => h.toLowerCase());
    const find = (re) => head.findIndex((h) => re.test(h));
    const iD = find(/date/), iDesc = find(/desc|detail|narr|merchant|particular|بيان/), iAmt = find(/^amount|amount$|مبلغ/), iDr = find(/debit|withdraw|مدين/), iCr = find(/credit|deposit|دائن/);
    const hasHeader = iD >= 0 && iDesc >= 0 && (iAmt >= 0 || iDr >= 0 || iCr >= 0);
    (hasHeader ? lines.slice(1) : lines).forEach((line, k) => {
      const n = (hasHeader ? k + 2 : k + 1);
      if (hasHeader) {
        const c = splitCSV(line);
        const date = parseDate(c[iD] || "");
        let amt = iAmt >= 0 ? parseAmount(c[iAmt]) : null;
        if (amt == null) { const dr = iDr >= 0 ? parseAmount(c[iDr]) : null, cr = iCr >= 0 ? parseAmount(c[iCr]) : null; amt = dr ? -Math.abs(dr) : cr ? Math.abs(cr) : null; }
        if (!date || amt == null) { skipped.push({ line: n, text: line, why: !date ? "No date I can read" : "No amount I can read" }); return; }
        rows.push({ line: n, date, desc: (c[iDesc] || "").replace(/\s+/g, " "), amount: amt });
      } else {
        const m = toWestern(line).match(/^(\S+(?:\s+[A-Za-z]{3,9}\s+\d{2,4})?)\s+(.+?)\s+([-+(]?[\d.,]+\)?(?:\s*(?:EGP|LE|ج\.م|CR|DR))?)$/i);
        const date = m && parseDate(m[1]);
        const amt = m && parseAmount(m[3]);
        if (!date || amt == null) { skipped.push({ line: n, text: line, why: "Couldn't find a date and amount on this line" }); return; }
        rows.push({ line: n, date, desc: m[2].replace(/\s+/g, " "), amount: amt });
      }
    });
    return { rows, skipped };
  }

  /* Strip the noise banks add, so "UBER *TRIP 8XK2 HELP.UBER.COM" and "UBER TRIP" match. */
  function merchant(desc) {
    return String(desc).toLowerCase()
      .replace(/\bpos\b\s*(purchase)?|\bpurchase\b|card\s*\d+|x{2,}\d+|\*+\w*|\bref[:#]?\s*\w+|\b\d{4,}\b|[#:]/g, " ")
      .replace(/help\.\S+|www\.\S+|\.com\S*/g, " ")
      .replace(/\b(?=\w*\d)(?=\w*[a-z])\w+\b/g, " ") // codes like 8xk2, p2a91c
      .replace(/\b(cairo|giza|egy|egypt|eg|alex|maadi|zamalek|new cairo|6 oct|sheikh zayed)\b/g, " ")
      .replace(/\s+/g, " ").trim().split(" ").slice(0, 3).join(" ");
  }

  /* Whole-word match, so "mobil" (the fuel brand) doesn't fire on "mobile recharge". */
  const has = (d, k) => new RegExp("(^|[^a-z0-9])" + k.trim().replace(/[.*+?^${}()|[\]\\/&]/g, "\\$&") + "([^a-z0-9]|$)").test(d);
  function categorise(row) {
    const d = " " + row.desc.toLowerCase() + " ";
    if (row.amount > 0) {
      const inc = RULES.find((r) => r.c === "income");
      const hit = inc.strong.find((k) => has(d, k));
      return hit ? { cat: "income", conf: "high", why: `Money in, and "${hit}" is an income source` } : { cat: "income", conf: "mid", why: "Money in. Source not recognised" };
    }
    for (const r of RULES) {
      if (r.c === "income") continue;
      const hit = r.strong.find((k) => has(d, k));
      if (hit) return { cat: r.c, conf: "high", why: `"${hit.trim()}" is a known ${CATS[r.c].toLowerCase()} merchant` };
    }
    const weak = RULES.filter((r) => r.c !== "income").map((r) => ({ c: r.c, k: r.weak.find((k) => has(d, k)) })).filter((x) => x.k);
    if (weak.length === 1) return { cat: weak[0].c, conf: "low", why: `Only a hint: the word "${weak[0].k}". Check it` };
    if (weak.length > 1) return { cat: "unknown", conf: "none", why: `Mixed hints (${weak.map((w) => w.k).join(", ")}). I won't guess` };
    return { cat: "unknown", conf: "none", why: "Merchant not recognised. I won't guess" };
  }

  const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

  function analyse(rows, overrides) {
    overrides = overrides || {};
    const tx = rows.map((r, i) => {
      const auto = categorise(r);
      const o = overrides[merchant(r.desc)];
      return Object.assign({ id: i, m: merchant(r.desc) }, r, o ? { cat: o, conf: "you", why: "You set this merchant" } : auto);
    });
    const out = tx.filter((t) => t.amount < 0);
    // Duplicates: same merchant, same amount, within 2 days.
    const dups = [];
    out.forEach((a, i) => out.slice(i + 1).forEach((b) => {
      if (a.m === b.m && a.amount === b.amount && Math.abs(days(a.date, b.date)) <= 2 && a.cat !== "transfer" && a.cat !== "cash") dups.push([a.id, b.id]);
    }));
    // Recurring: same merchant 2+ times, near-identical amounts (within 2%), 25 to 35 days apart.
    // Groceries every month at a different total are habits, not subscriptions.
    const byM = {};
    out.forEach((t) => (byM[t.m] = byM[t.m] || []).push(t));
    const recurring = Object.entries(byM).filter(([m, a]) => {
      if (a.length < 2) return false;
      const s = [...a].sort((x, y) => x.date.localeCompare(y.date));
      const gaps = s.slice(1).map((t, i) => days(s[i].date, t.date));
      const amts = s.map((t) => -t.amount), base = median(amts);
      return gaps.every((g) => g >= 25 && g <= 35) && Math.max(...amts) <= Math.min(...amts) * 1.02;
    }).map(([m, a]) => ({ m, name: a[0].desc, amount: -median(a.map((t) => t.amount)), n: a.length, cat: a[0].cat, ids: a.map((t) => t.id) }));
    // Unusual: more than 3x the typical purchase in its category (3+ purchases needed), or,
    // in a thin category, more than 8x the typical purchase overall. Recurring, transfers and cash are excluded.
    const recIds = new Set(recurring.flatMap((r) => r.ids));
    const pool = out.filter((t) => !recIds.has(t.id) && t.cat !== "transfer" && t.cat !== "cash");
    const allMed = median(pool.map((t) => -t.amount));
    const unusual = [];
    pool.forEach((t) => {
      const same = pool.filter((x) => x.cat === t.cat && x.id !== t.id);
      const base = same.length >= 2 ? median(same.map((x) => -x.amount)) : allMed;
      const k = same.length >= 2 ? 3 : 8;
      if (-t.amount > base * k) unusual.push({ id: t.id, x: (-t.amount / base).toFixed(1), med: base, vs: same.length >= 2 ? "category" : "overall" });
    });
    const totals = {};
    out.forEach((t) => (totals[t.cat] = (totals[t.cat] || 0) - t.amount));
    const income = tx.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
    const spent = out.reduce((s, t) => s - t.amount, 0);
    const dates = tx.map((t) => t.date).sort();
    return { tx, totals, income, spent, dups, recurring, unusual, from: dates[0], to: dates[dates.length - 1], needYou: tx.filter((t) => t.cat === "unknown" || t.conf === "low") };
  }

  /* Rows in the same columns as the Monthly Budget tracker on Gumroad. */
  function toBudgetCSV(a) {
    const q = (s) => `"${String(s == null ? "" : s).replace(/"/g, '""')}"`;
    return [["Date", "Description", "Category", "Amount (EGP)", "Type", "Confidence"], ...a.tx.map((t) => [t.date, t.desc, CATS[t.cat], Math.abs(t.amount).toFixed(2), t.amount < 0 ? "Expense" : "Income", t.conf])].map((r) => r.map(q).join(",")).join("\n");
  }

  const api = { CATS, parse, parseDate, parseAmount, merchant, categorise, analyse, toBudgetCSV };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Ledger = api;
})(typeof window !== "undefined" ? window : globalThis);
