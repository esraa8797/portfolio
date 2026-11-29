/* Sample statement (fictional person, real-style merchant strings) and hand-labelled evals.
   I labelled every line BEFORE writing the rules, so the score can't be tuned to the data. */
(function (root) {
  const SAMPLE = `Date,Description,Debit,Credit
01/10/2026,PAYROLL JADWA TECH SALARY OCT,,28500.00
01/10/2026,VODAFONE EG POSTPAID BILL,450.00,
02/10/2026,TALABAT EGYPT ORD 88213,245.50,
03/10/2026,UBER *TRIP 8XK2 HELP.UBER.COM,87.00,
04/10/2026,CARREFOUR MAADI CITY CENTRE,1340.25,
05/10/2026,NETFLIX.COM,240.00,
05/10/2026,SPOTIFY P2A91C,99.99,
07/10/2026,INSTAPAY TRANSFER TO M HASSAN,3000.00,
09/10/2026,EL EZABY PHARMACY ZAMALEK,312.00,
11/10/2026,TALABAT EGYPT ORD 88901,189.00,
12/10/2026,ATM WITHDRAWAL CIB 0451,2000.00,
14/10/2026,CAIRO CAFE CORNER,120.00,
15/10/2026,FIGMA MONTHLY,780.00,
16/10/2026,UBER *TRIP 9QL1 HELP.UBER.COM,64.00,
18/10/2026,NOON.COM EG,890.00,
20/10/2026,GUMROAD PAYOUT,,610.00
22/10/2026,SEOUDI MARKET,655.40,
25/10/2026,HASSAN EL SAYED TRADING,1150.00,
27/10/2026,CAREEM RIDE,110.00,
29/10/2026,SMS FEE OCT,15.00,
01/11/2026,PAYROLL JADWA TECH SALARY NOV,,28500.00
01/11/2026,VODAFONE EG POSTPAID BILL,450.00,
02/11/2026,TALABAT EGYPT ORD 90122,212.00,
04/11/2026,CARREFOUR MAADI CITY CENTRE,1290.80,
04/11/2026,NETFLIX.COM,240.00,
05/11/2026,SPOTIFY P2A91C,99.99,
06/11/2026,UBER *TRIP 2MM7 HELP.UBER.COM,92.00,
08/11/2026,AMAZON.EG MARKETPLACE,6450.00,
08/11/2026,TALABAT EGYPT ORD 90577,198.50,
08/11/2026,TALABAT EGYPT ORD 90577,198.50,
10/11/2026,INSTAPAY TRANSFER TO M HASSAN,3000.00,
13/11/2026,BLUE NILE KITCHEN & GRILL,460.00,
14/11/2026,FIGMA MONTHLY,780.00,
15/11/2026,SHAHID VIP,149.00,
17/11/2026,ATM WITHDRAWAL CIB 0451,1500.00,
19/11/2026,KAZYON 112,284.00,
21/11/2026,UPWORK ESCROW REFUND,,1200.00
23/11/2026,ZED MALL PARKING,40.00,
24/11/2026,MOBILE RECHARGE / ORANGE,100.00,
26/11/2026,SAMIR & SONS,725.00,
not a transaction line from the PDF footer`;

  /* Expected category for each line, in order. "unknown" means the honest answer is "ask the person". */
  const LABELS = ["income", "bills", "food", "transport", "groceries", "subs", "subs", "transfer", "health", "food", "cash", "food", "subs", "transport", "shopping", "income", "groceries", "unknown", "transport", "fees",
    "income", "bills", "food", "groceries", "subs", "subs", "transport", "shopping", "food", "food", "transfer", "food", "subs", "subs", "cash", "groceries", "income", "transport", "bills", "unknown"];

  const EXPECT = {
    recurring: ["vodafone", "netflix", "spotify", "figma", "instapay"],
    duplicates: 1,
    unusual: ["amazon"],
    skipped: 1
  };

  /* Parser edge cases: formats real statements actually come in. */
  const PARSE_CASES = [
    { in: "12/11/2026  TALABAT CAIRO  -245.00", want: { date: "2026-11-12", amount: -245 } },
    { in: "2026-11-03 SALARY TRANSFER 28,500.00 CR", want: { date: "2026-11-03", amount: 28500 } },
    { in: "05 Nov 2026 NETFLIX.COM (240.00)", want: { date: "2026-11-05", amount: -240 } },
    { in: "٠٧/١١/٢٠٢٦ فوري بيل ١٢٠٫٠٠ DR", want: null, note: "Arabic decimal separator ٫ is not read yet" },
    { in: "14.11.26 KAZYON 1.250,50 DR", want: { date: "2026-11-14", amount: -1250.5 } }
  ];

  function evals(L) {
    const p = L.parse(SAMPLE), a = L.analyse(p.rows);
    const cat = a.tx.map((t, i) => ({ i, desc: t.desc, want: LABELS[i], got: t.cat, conf: t.conf, ok: t.cat === LABELS[i] }));
    const confident = cat.filter((c) => c.conf === "high");
    const wrongButSure = confident.filter((c) => !c.ok);
    const recM = a.recurring.map((r) => r.m);
    const checks = [
      { name: "Recurring charges found", ok: EXPECT.recurring.every((k) => recM.some((m) => m.includes(k))) && recM.length === EXPECT.recurring.length, detail: recM.join(", ") },
      { name: "Duplicate charge caught", ok: a.dups.length === EXPECT.duplicates, detail: a.dups.length + " pair(s)" },
      { name: "Unusual spend flagged", ok: a.unusual.length === 1 && /amazon/i.test(a.tx[a.unusual[0].id].desc), detail: a.unusual.map((u) => a.tx[u.id].desc).join(", ") },
      { name: "Unreadable line kept aside, not dropped", ok: p.skipped.length === EXPECT.skipped, detail: p.skipped.map((s) => "line " + s.line).join(", ") }
    ];
    const parse = PARSE_CASES.map((c) => {
      const r = L.parse(c.in).rows[0];
      const ok = c.want ? !!r && r.date === c.want.date && Math.abs(r.amount - c.want.amount) < 0.001 : !r;
      return { name: c.in, ok, detail: c.note || (r ? `${r.date} · ${r.amount}` : "skipped") };
    });
    return { cat, accuracy: cat.filter((c) => c.ok).length, total: cat.length, confident: confident.length, wrongButSure: wrongButSure.length, checks, parse };
  }

  const api = { SAMPLE, LABELS, evals };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LedgerData = api;
})(typeof window !== "undefined" ? window : globalThis);
