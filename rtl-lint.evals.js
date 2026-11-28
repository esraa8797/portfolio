/* Evals for RTL Lint. Each case says which rules MUST fire and which MUST NOT.
   Clean cases exist to catch false alarms, which hurt trust more than misses. */
(function (root) {
  const CASES = [
    { name: "Arabic page without dir", html: '<html lang="ar"><body><p>مرحبا</p></body></html>', expect: ["html-dir"], forbid: ["html-lang"] },
    { name: "Arabic page without lang", html: '<html dir="rtl"><body><p>مرحبا</p></body></html>', expect: ["html-lang"], forbid: ["html-dir"] },
    { name: "Correct Arabic root (clean)", html: '<html lang="ar" dir="rtl"><body><p>مرحبا بك</p></body></html>', expect: [], forbid: ["html-dir", "html-lang", "no-dir"] },
    { name: "English page is ignored (clean)", html: '<html lang="en"><body><p>Hello</p><input name="q"></body></html>', expect: [], forbid: ["html-dir", "field-dir-auto"] },
    { name: "Snippet with Arabic, no dir anywhere", html: "<div><p>تسجيل الدخول</p></div>", expect: ["no-dir"] },
    { name: "Text input needs dir=auto", html: '<form dir="rtl"><label>الاسم</label><input type="text"></form>', expect: ["field-dir-auto"] },
    { name: "Email field should be LTR", html: '<form dir="rtl"><label>البريد</label><input type="email"></form>', expect: ["ltr-field"], forbid: ["field-dir-auto"] },
    { name: "Field already has dir (clean)", html: '<form dir="rtl"><label>الاسم</label><input type="text" dir="auto"></form>', expect: [], forbid: ["field-dir-auto"] },
    { name: "Arabic inside dir=ltr", html: '<div dir="rtl"><p dir="ltr">الرصيد المتاح</p></div>', expect: ["arabic-in-ltr"] },
    { name: "Directional chevron", html: '<div dir="rtl"><i class="icon chevron-right"></i><span>التالي</span></div>', expect: ["directional-icon"] },
    { name: "Mirrored chevron (clean)", html: '<div dir="rtl"><i class="icon chevron-right rtl-flip"></i><span>التالي</span></div>', expect: [], forbid: ["directional-icon"] },
    { name: "Mixed script with punctuation", html: '<p dir="rtl">حمّل تطبيق Payout Desk.</p>', expect: ["mixed-script"] },
    { name: "Mixed script isolated with bdi (clean)", html: '<p dir="rtl">حمّل تطبيق <bdi>Payout Desk.</bdi></p>', expect: [], forbid: ["mixed-script"] },
    { name: "Physical margins", css: ".card{margin-left:16px;padding-right:8px}", expect: ["physical-property"] },
    { name: "Logical margins (clean)", css: ".card{margin-inline-start:16px;padding-inline-end:8px}", expect: [], forbid: ["physical-property"] },
    { name: "Absolute left/right", css: ".badge{position:absolute;right:12px;top:0}", expect: ["physical-property"] },
    { name: "Text align left", css: "p{text-align:left}", expect: ["physical-value"] },
    { name: "Text align center (clean)", css: "p{text-align:center}", expect: [], forbid: ["physical-value"] },
    { name: "Letter spacing on headings", css: "h1{letter-spacing:.05em}", expect: ["letter-spacing"] },
    { name: "Letter spacing zero (clean)", css: "h1{letter-spacing:0}", expect: [], forbid: ["letter-spacing"] },
    { name: "Tight line height", css: "body{line-height:1.2}", expect: ["line-height"] },
    { name: "Comfortable line height (clean)", css: "body{line-height:1.6}", expect: [], forbid: ["line-height"] },
    { name: "Latin-only font stack", css: 'body{font-family:"Inter","Helvetica Neue"}', expect: ["font-stack"] },
    { name: "Arabic font in stack (clean)", css: 'body{font-family:"Inter","Cairo",sans-serif}', expect: [], forbid: ["font-stack"] },
    { name: "Italic emphasis", css: "em{font-style:italic}", expect: ["italic"] },
    { name: "Asymmetric 4-value padding", css: ".btn{padding:8px 24px 8px 12px}", expect: ["shorthand-asymmetric"] },
    { name: "Symmetric 4-value padding (clean)", css: ".btn{padding:8px 16px 8px 16px}", expect: [], forbid: ["shorthand-asymmetric"] },
    { name: "Forced LTR on a container", css: ".content{direction:ltr}", expect: ["forced-ltr"] },
    { name: "Inline <style> is linted too", html: '<html lang="ar" dir="rtl"><style>.x{float:left}</style><p>نص</p></html>', expect: ["physical-value"] },
    { name: "Comments are not code (clean)", css: "/* margin-left: 10px */ .a{color:red}", expect: [], forbid: ["physical-property"] }
  ];

  const FIX_CASES = [
    { in: ".a{margin-left:4px}", out: ".a{margin-inline-start:4px}" },
    { in: ".a{ padding-right: 2px; left: 0 }", out: ".a{ padding-inline-end: 2px; inset-inline-start: 0 }" },
    { in: "p{text-align:right}", out: "p{text-align:end}" },
    { in: ".b{border-top-left-radius:8px}", out: ".b{border-start-start-radius:8px}" },
    { in: ".c{padding:8px 24px 8px 12px}", out: ".c{padding-block:8px 8px; padding-inline:12px 24px}" },
    { in: ".d{margin-inline-start:4px}", out: ".d{margin-inline-start:4px}" }
  ];

  function run(L) {
    const results = CASES.map((c) => {
      const got = new Set(L.lint(c.html || "", c.css || "").findings.map((f) => f.rule));
      const missed = (c.expect || []).filter((r) => !got.has(r));
      const falseAlarms = (c.forbid || []).filter((r) => got.has(r));
      return { name: c.name, pass: !missed.length && !falseAlarms.length, missed, falseAlarms, got: [...got] };
    });
    const fixes = FIX_CASES.map((c) => { const got = L.fixCSS(c.in); return { name: "fix: " + c.in, pass: got === c.out, got, want: c.out }; });
    const all = [...results, ...fixes];
    return { total: all.length, passed: all.filter((r) => r.pass).length, results: all };
  }

  const api = { CASES, FIX_CASES, run };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RTLLintEvals = api;
})(typeof window !== "undefined" ? window : globalThis);
