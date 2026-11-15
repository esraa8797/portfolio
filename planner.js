/* Content Ops Planner: scheduling engine.
   Dates are handled as UTC midnight to avoid timezone drift.
   Weekday: 0=Sun ... 4=Thu, 5=Fri, 6=Sat. Working week = Sun-Thu. */
(function (root) {
  const DAY = 86400000;
  const NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const parse = (s) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  };
  const fmt = (dt) => dt.toISOString().slice(0, 10);
  const add = (dt, n) => new Date(dt.getTime() + n * DAY);
  const isWork = (dt) => {
    const w = dt.getUTCDay();
    return w <= 4; // Sun-Thu
  };
  const prevWork = (dt) => { let x = dt; while (!isWork(x)) x = add(x, -1); return x; };
  const nextWork = (dt) => { let x = add(dt, 1); while (!isWork(x)) x = add(x, 1); return x; };

  /* Publish dates: given start date, weekdays (array of 0-6), and total posts. */
  function publishDates(start, weekdays, total) {
    const out = [];
    let cur = parse(start);
    const set = new Set(weekdays);
    let guard = 0;
    while (out.length < total && guard++ < 2000) {
      if (set.has(cur.getUTCDay())) out.push(cur);
      cur = add(cur, 1);
    }
    return out;
  }

  /* Format mix: at most `maxCarousels` carousels, reels go last, rest static. */
  function formats(total, maxCarousels, reels) {
    const f = [];
    const statics = Math.max(0, total - maxCarousels - reels);
    for (let i = 0; i < statics; i++) f.push("static");
    for (let i = 0; i < maxCarousels && f.length + i < total - reels; i++) f.push("carousel");
    while (f.length < total - reels) f.push("static");
    for (let i = 0; i < reels; i++) f.push("reel");
    return f.slice(0, total);
  }

  /* Design deadlines: first design due `lead` days before first publish (rolled back
     to a working day), then one per consecutive working day in publish order.
     Reels are outside the chain. Warns if a deadline is not before its publish date. */
  function build(cfg) {
    const {
      start, weekdays, weeks, lead = 3, maxCarousels = 1, reels = 0, pillars = [], brand = "Brand",
    } = cfg;
    const total = weekdays.length * weeks;
    const pubs = publishDates(start, weekdays, total);
    const fm = formats(pubs.length, maxCarousels, Math.min(reels, pubs.length));
    let deadline = null;
    const rows = pubs.map((p, i) => {
      let due = null, warn = null;
      if (fm[i] !== "reel") {
        due = deadline === null ? prevWork(add(pubs[0], -lead)) : nextWork(deadline);
        deadline = due;
        if (due.getTime() >= p.getTime()) warn = "Design due on or after publish date";
        else if ((p - due) / DAY < 1) warn = "No buffer";
      }
      return {
        n: i + 1,
        brand,
        publish: fmt(p),
        publishDay: NAMES[p.getUTCDay()],
        format: fm[i],
        pillar: pillars.length ? pillars[i % pillars.length] : "",
        due: due ? fmt(due) : "",
        dueDay: due ? NAMES[due.getUTCDay()] : "",
        warn,
      };
    });
    return rows;
  }

  function toCSV(rows) {
    const head = ["#", "Brand", "Publish date", "Day", "Format", "Pillar", "Design due", "Due day", "Warning"];
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    return [head.map(esc).join(",")]
      .concat(rows.map((r) => [r.n, r.brand, r.publish, r.publishDay, r.format, r.pillar, r.due, r.dueDay, r.warn].map(esc).join(",")))
      .join("\n");
  }

  const api = { build, toCSV, publishDates, formats, parse, fmt };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Planner = api;
})(typeof window !== "undefined" ? window : globalThis);
