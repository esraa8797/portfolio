/* RTL Lint: finds right-to-left problems in HTML + CSS and rewrites the CSS to logical properties.
   No server, no API key: everything runs in the browser (or Node, for the evals). */
(function (root) {
  "use strict";

  const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
  const LATIN_WORD = /[A-Za-z]{2,}|\d/;
  const ARABIC_FONTS = /(cairo|tajawal|almarai|amiri|noto (sans|naskh|kufi) arabic|ibm plex sans arabic|readex|rubik|changa|el messiri|harmattan|lateef|scheherazade|markazi|alexandria|vazir|vazirmatn|baloo bhaijaan|reem kufi|mada|tahoma|arial|segoe ui|geeza|system-ui|-apple-system|sans-serif|serif)/i;

  /* Physical → logical. Order matters: longer names first. */
  const LOGICAL = [
    ["border-top-left-radius", "border-start-start-radius"],
    ["border-top-right-radius", "border-start-end-radius"],
    ["border-bottom-left-radius", "border-end-start-radius"],
    ["border-bottom-right-radius", "border-end-end-radius"],
    ["margin-left", "margin-inline-start"],
    ["margin-right", "margin-inline-end"],
    ["padding-left", "padding-inline-start"],
    ["padding-right", "padding-inline-end"],
    ["border-left-width", "border-inline-start-width"],
    ["border-right-width", "border-inline-end-width"],
    ["border-left-color", "border-inline-start-color"],
    ["border-right-color", "border-inline-end-color"],
    ["border-left-style", "border-inline-start-style"],
    ["border-right-style", "border-inline-end-style"],
    ["border-left", "border-inline-start"],
    ["border-right", "border-inline-end"],
    ["left", "inset-inline-start"],
    ["right", "inset-inline-end"]
  ];
  const LOGICAL_MAP = new Map(LOGICAL);
  const VALUE_FIX = { "text-align": { left: "start", right: "end" }, float: { left: "inline-start", right: "inline-end" }, clear: { left: "inline-start", right: "inline-end" } };

  /* ---------- CSS ---------- */
  function lineOf(text, index) { return text.slice(0, index).split("\n").length; }

  function parseDecls(css) {
    const out = [];
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
    const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
    let r;
    while ((r = ruleRe.exec(clean))) {
      const selector = r[1].trim();
      if (selector.startsWith("@")) continue;
      const bodyStart = r.index + r[0].indexOf("{") + 1;
      const declRe = /([-a-zA-Z]+)\s*:\s*([^;]+)/g;
      let d;
      while ((d = declRe.exec(r[2]))) {
        out.push({ selector, prop: d[1].toLowerCase(), value: d[2].trim(), line: lineOf(clean, bodyStart + d.index), raw: d[0] });
      }
    }
    return out;
  }

  function lintCSS(css) {
    const f = [];
    const add = (sev, rule, line, msg, fix) => f.push({ sev, rule, line, src: "css", msg, fix });
    for (const d of parseDecls(css)) {
      const { prop, value, line, selector } = d;
      const v = value.toLowerCase().replace(/\s*!important/, "");
      if (LOGICAL_MAP.has(prop)) {
        add("warn", "physical-property", line, `\`${prop}\` stays on the same side in Arabic. Use \`${LOGICAL_MAP.get(prop)}\`.`, `${LOGICAL_MAP.get(prop)}: ${value}`);
      }
      if (VALUE_FIX[prop] && VALUE_FIX[prop][v]) {
        add("warn", "physical-value", line, `\`${prop}: ${v}\` won't flip. Use \`${VALUE_FIX[prop][v]}\`.`, `${prop}: ${VALUE_FIX[prop][v]}`);
      }
      if ((prop === "margin" || prop === "padding") && value.split(/\s+/).length === 4) {
        const p = value.split(/\s+/);
        if (p[1] !== p[3]) add("warn", "shorthand-asymmetric", line, `4-value \`${prop}\` has different left/right values (${p[1]} / ${p[3]}). They won't swap in RTL.`, `${prop}-block: ${p[0]} ${p[2]}; ${prop}-inline: ${p[3]} ${p[1]}`);
      }
      if (prop === "border-radius" && value.split(/\s+/).length === 4) {
        const p = value.split(/\s+/);
        if (p[0] !== p[1] || p[2] !== p[3]) add("info", "radius-asymmetric", line, "Asymmetric 4-value `border-radius` keeps its corners in RTL. Use the logical corner properties if the shape should mirror.", null);
      }
      if (prop === "letter-spacing" && !/^(0|normal|0px|0em|0rem)$/.test(v)) {
        add("error", "letter-spacing", line, `\`letter-spacing: ${value}\` on \`${selector}\` breaks the joins between Arabic letters. Reset it for Arabic: \`:lang(ar) ${selector} { letter-spacing: 0 }\`.`, `letter-spacing: 0`);
      }
      if (prop === "line-height") {
        const n = parseFloat(v);
        if (!v.endsWith("px") && !v.endsWith("rem") && !v.endsWith("em") && n > 0 && n < 1.4) add("warn", "line-height", line, `\`line-height: ${value}\` is tight for Arabic. Marks above and below letters get clipped. Aim for 1.5+ on body text.`, "line-height: 1.6");
      }
      if (prop === "font-style" && v === "italic") add("warn", "italic", line, "Arabic has no true italic. Browsers fake it by slanting, which looks broken. Use weight or color for emphasis.", null);
      if (prop === "text-transform" && v === "uppercase") add("info", "uppercase", line, "`text-transform: uppercase` does nothing to Arabic. If it carries meaning (e.g. labels), the Arabic version loses it.", null);
      if (prop === "font-family" && !ARABIC_FONTS.test(v)) add("warn", "font-stack", line, `\`${value}\` has no Arabic-capable font, so Arabic falls back to a random system font. Add one (e.g. Cairo, IBM Plex Sans Arabic) before the generic family.`, `font-family: ${value.replace(/,?\s*$/, "")}, "IBM Plex Sans Arabic", sans-serif`);
      if (prop === "transform" && /translatex\(\s*-?[1-9]/.test(v)) add("info", "translate", line, "`translateX` moves the same way in both directions. If this is a slide-in or offset, flip it under `[dir=rtl]`.", null);
      if (prop === "background-position" && /\b(left|right)\b/.test(v)) add("info", "bg-position", line, `\`background-position: ${value}\` won't mirror. Check icons and decorative images in RTL.`, null);
      if (prop === "direction" && v === "ltr") add("warn", "forced-ltr", line, `\`direction: ltr\` on \`${selector}\` forces left-to-right. Only use it on things that are always LTR (code, phone numbers, IBANs).`, null);
    }
    return f;
  }

  function fixCSS(css) {
    let out = css;
    for (const [phys, logi] of LOGICAL) {
      out = out.replace(new RegExp(`(^|[;{\\s])${phys}(\\s*:)`, "g"), `$1${logi}$2`);
    }
    for (const prop of Object.keys(VALUE_FIX)) {
      out = out.replace(new RegExp(`(${prop}\\s*:\\s*)(left|right)\\b`, "gi"), (m, a, b) => a + VALUE_FIX[prop][b.toLowerCase()]);
    }
    out = out.replace(/(^|[;{\s])(margin|padding)(\s*:\s*)([^;{}]+)/g, (m, pre, prop, colon, val) => {
      const p = val.trim().replace(/\s*!important$/, "").split(/\s+/);
      if (p.length !== 4 || p[1] === p[3]) return m;
      return `${pre}${prop}-block${colon}${p[0]} ${p[2]}; ${prop}-inline${colon}${p[3]} ${p[1]}`;
    });
    return out;
  }

  /* ---------- HTML ---------- */
  function lintHTML(html) {
    const f = [];
    const add = (sev, rule, line, msg, fix) => f.push({ sev, rule, line, src: "html", msg, fix });
    if (!html.trim()) return f;
    const hasArabic = ARABIC.test(html.replace(/<[^>]+>/g, " "));
    const htmlTag = html.match(/<html\b[^>]*>/i);
    if (hasArabic) {
      if (htmlTag) {
        const t = htmlTag[0];
        const ln = lineOf(html, htmlTag.index);
        if (!/\bdir\s*=\s*["']?rtl/i.test(t)) add("error", "html-dir", ln, "Page has Arabic text but `<html>` has no `dir=\"rtl\"`. Layout, punctuation and scrollbars will all sit on the wrong side.", '<html lang="ar" dir="rtl">');
        if (!/\blang\s*=\s*["']?ar/i.test(t)) add("warn", "html-lang", ln, "`<html>` has no `lang=\"ar\"`. Screen readers will read Arabic with an English voice, and `:lang(ar)` CSS won't match.", '<html lang="ar" dir="rtl">');
      } else if (!/\bdir\s*=\s*["']?(rtl|auto)/i.test(html)) {
        add("error", "no-dir", 1, "Arabic text found but nothing in this snippet sets `dir=\"rtl\"`. Set it on the root element of the Arabic content.", 'dir="rtl"');
      }
    }
    const tagRe = /<([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g;
    let m;
    while ((m = tagRe.exec(html))) {
      const [whole, tag, attrs] = m;
      const ln = lineOf(html, m.index);
      const t = tag.toLowerCase();
      if ((t === "input" || t === "textarea") && !/\btype\s*=\s*["']?(checkbox|radio|submit|button|hidden|range|color|file|image|reset)/i.test(attrs) && !/\bdir\s*=/i.test(attrs) && hasArabic) {
        const isLTRField = /\btype\s*=\s*["']?(email|url|tel|number|password)/i.test(attrs);
        if (isLTRField) add("info", "ltr-field", ln, `This ${(attrs.match(/type\s*=\s*["']?(\w+)/i) || [])[1]} field is always LTR. Add \`dir="ltr"\` so the caret and text don't jump in an RTL page.`, 'dir="ltr"');
        else add("warn", "field-dir-auto", ln, `\`<${t}>\` without \`dir="auto"\`: when someone types English (or a URL, or a number) into an Arabic page, the text runs backwards.`, 'dir="auto"');
      }
      if (/\bdir\s*=\s*["']?ltr/i.test(attrs) && t !== "input" && t !== "code" && t !== "pre") {
        const after = html.slice(m.index + whole.length, m.index + whole.length + 200);
        if (ARABIC.test(after.split("<")[0])) add("error", "arabic-in-ltr", ln, `\`<${t} dir="ltr">\` contains Arabic text. It will render left-to-right with punctuation on the wrong side.`, 'dir="rtl"');
      }
      if (/\bclass\s*=\s*["'][^"']*\b(arrow|chevron|caret|angle)-(left|right)\b/i.test(attrs) && !/\b(flip|mirror|rtl-flip|rtl:)/i.test(attrs)) {
        add("info", "directional-icon", ln, "Directional icon (arrow/chevron). Back/next arrows should point the other way in RTL. Mirror it with `[dir=rtl] .icon { transform: scaleX(-1) }`.", null);
      }
    }
    /* Mixed-script text nodes: Latin words or digits inside Arabic, not isolated. */
    const textRe = />([^<]+)</g;
    while ((m = textRe.exec(html))) {
      const text = m[1];
      if (!ARABIC.test(text) || !LATIN_WORD.test(text)) continue;
      const before = html.slice(Math.max(0, m.index - 80), m.index + 1);
      if (/<bdi\b[^>]*>$|dir\s*=\s*["']?auto[^>]*>$/i.test(before)) continue;
      if (/[A-Za-z0-9][^A-Za-z0-9؀-ۿ]*[.:,!؟?)]\s*$|^\s*[(\-–—]|[A-Za-z0-9]\s*[-–—/]\s*[A-Za-z0-9]/.test(text.trim())) {
        add("warn", "mixed-script", lineOf(html, m.index), `Mixed Arabic + Latin/numbers next to punctuation: "${text.trim().slice(0, 50)}". This is where text visibly jumbles. Wrap the Latin part in \`<bdi>\`.`, "<bdi>…</bdi>");
      }
    }
    return f;
  }

  /* ---------- Score ---------- */
  function score(findings) {
    const w = { error: 15, warn: 6, info: 1 };
    const s = 100 - findings.reduce((a, x) => a + (w[x.sev] || 0), 0);
    return Math.max(0, Math.min(100, s));
  }

  function lint(html, css) {
    const styleBlocks = [];
    const htmlOnly = (html || "").replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (m, c) => { styleBlocks.push(c); return m.replace(/[^\n]/g, " "); });
    const findings = [...lintHTML(html || ""), ...lintCSS((css || "") + "\n" + styleBlocks.join("\n"))];
    const order = { error: 0, warn: 1, info: 2 };
    findings.sort((a, b) => order[a.sev] - order[b.sev] || a.line - b.line);
    return { findings, score: score(findings), fixedCSS: fixCSS(css || "") };
  }

  const api = { lint, lintCSS, lintHTML, fixCSS, score };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RTLLint = api;
})(typeof window !== "undefined" ? window : globalThis);
