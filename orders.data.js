/* Test messages written the way customers actually type on WhatsApp, each hand-labelled
   with what a careful shop owner would understand. Names, numbers and addresses are fictional. */
(function (root) {
  const CASES = [
    { msg: "السلام عليكم عايز ٢ كيلو رز وكيلو سكر و ٢ لتر لبن\nالعنوان ١٢ شارع النصر عمارة ٤ الدور التالت",
      want: { rice: 2, sugar: 1, milk: 2 }, ask: [], addr: true },
    { msg: "ممكن طبقين بيض ونص كيلو جبنة رومي، عنواني: ش التحرير برج النيل شقة ٩",
      want: { eggs: 2, romi: 0.5 }, ask: [], addr: true },
    { msg: "عاوزة ربع جبنة و ١٠ عيش",
      want: { bread: 10 }, ask: ["which", "address"], addr: false },
    { msg: "هات كيلو ونص رز و ازازة زيت العنوان ٧ شارع مصطفى النحاس",
      want: { rice: 1.5, oil: 1 }, ask: [], addr: true },
    { msg: "عايز عيش",
      want: {}, ask: ["howmany", "address"], addr: false },
    { msg: "٣ كيلو سكر وعلبتين شاي و كيس شيبسي\nعنوان: عمارة ١٥ ش عباس العقاد",
      want: { sugar: 3, tea: 2 }, ask: [], addr: true, unknown: true },
    { msg: "اتنين لتر لبن و ٢٠ رغيف\nالعنوان ٤ ش الجلاء\nرقمي ٠١٠١٢٣٤٥٦٧٨",
      want: { milk: 2, bread: 20 }, ask: [], addr: true, phone: "01012345678" },
    { msg: "ممكن ٦ بيضات بس وكيلو جبنه بيضا عنواني ٢٢ شارع الحجاز",
      want: { eggs: 0.2, white: 1 }, ask: [], addr: true },
    { msg: "السلام عليكم يا حاج ازيك",
      want: {}, ask: ["address"], addr: false },
    { msg: "تلاته كيلو رز + كيلو سكر + لتر زيت\nالعنوان: ٣ ش الثورة الدور الأول\nالساعة ٥ العصر",
      want: { rice: 3, sugar: 1, oil: 1 }, ask: [], addr: true, when: true },
    { msg: "عايز رومي تمن و جبنة دمياطي نص العنوان ٩ شارع شبرا",
      want: { romi: 0.125, white: 0.5 }, ask: [], addr: true },
    { msg: "٢ كيلو رز ٢ كيلو سكر العنوان ١ ش البحر",
      want: { rice: 2, sugar: 2 }, ask: [], addr: true, note: "No و between items: a common way people type" }
  ];

  function run(O) {
    return CASES.map((c) => {
      const o = O.parse(c.msg);
      const got = {}; o.items.forEach((i) => (got[i.id] = +i.qty.toFixed(3)));
      const itemsOk = JSON.stringify(Object.entries(got).sort()) === JSON.stringify(Object.entries(c.want).sort());
      const asks = o.questions.map((q) => q.kind).sort();
      const askOk = JSON.stringify(asks) === JSON.stringify([...c.ask].sort());
      const addrOk = !!o.address === c.addr;
      const extraOk = (c.phone ? o.phone === c.phone : true) && (c.unknown ? o.unknown.length > 0 : true) && (c.when ? !!o.when : true);
      return { msg: c.msg, ok: itemsOk && askOk && addrOk && extraOk, got, want: c.want, asks, wantAsk: c.ask, note: c.note || "" };
    });
  }

  const SAMPLE_CHATS = [
    { from: "أم يوسف", msg: CASES[0].msg },
    { from: "منى", msg: CASES[2].msg },
    { from: "أستاذ كريم", msg: CASES[6].msg },
    { from: "سارة", msg: CASES[5].msg }
  ];

  const api = { CASES, run, SAMPLE_CHATS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.OrdersData = api;
})(typeof window !== "undefined" ? window : globalThis);
