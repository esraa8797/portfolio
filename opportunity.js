/* Opportunity Finder: reads listings, filters, scores and ranks them against a profile.
   Design rule: the model (optional) only READS a listing into fields. Rules DECIDE, so every
   ranking can be explained line by line. Works in the browser and in Node (for the evals). */
(function (root) {
  "use strict";
  const DAY = 86400000;
  const norm = (s) => String(s || "").toLowerCase();
  /* Short terms ("ai", "ux") must match as whole words, or "email" would count as AI. */
  const has = (hay, term) => { const t = norm(term); return t.length <= 3 ? new RegExp(`(^|[^a-z])${t.replace(/[/]/g, "\\/")}([^a-z]|$)`).test(hay) : hay.includes(t); };

  const LOC_WORDS = { cairo: "Cairo", egypt: "Egypt", remote: "Remote", riyadh: "Riyadh", jeddah: "Jeddah", dubai: "Dubai", "abu dhabi": "Abu Dhabi", doha: "Doha", "saudi": "Saudi Arabia", uae: "UAE", berlin: "Berlin", germany: "Germany", london: "London", amman: "Amman" };
  const GULF = ["Riyadh", "Jeddah", "Dubai", "Abu Dhabi", "Doha", "Saudi Arabia", "UAE"];
  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

  /* Rule-based reader for pasted text. Returns the same fields an LLM reader would. */
  function parse(text) {
    const t = String(text || "");
    const l = norm(t);
    const firstLine = t.split("\n").map((s) => s.trim()).find(Boolean) || "Untitled";
    const type = /scholarship|fellowship|master'?s|grant|bursary|منحة/.test(l) ? "scholarship" : /intern/.test(l) ? "internship" : "job";
    const locations = [...new Set(Object.keys(LOC_WORDS).filter((k) => new RegExp(`\\b${k}\\b`).test(l)).map((k) => LOC_WORDS[k]))];
    let deadline = null;
    const iso = t.match(/(20\d\d)-(\d\d)-(\d\d)/);
    const dmy = t.match(/\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(20\d\d)/i);
    if (iso) deadline = `${iso[1]}-${iso[2]}-${iso[3]}`;
    else if (dmy) deadline = new Date(Date.UTC(+dmy[3], MONTHS[dmy[2].toLowerCase().slice(0, 3)], +dmy[1])).toISOString().slice(0, 10);
    const yrs = l.match(/(\d+)\s*\+?\s*(?:-\s*\d+\s*)?years?/);
    const languages = [/arabic|عربي/.test(l) && "Arabic", /english/.test(l) && "English", /german|deutsch/.test(l) && "German"].filter(Boolean);
    const lines = t.split("\n").slice(1).join(" ");
    return { title: firstLine.replace(/^[-•*\s]+/, "").slice(0, 90), type, locations, deadline, minYears: yrs ? +yrs[1] : 0, languages, text: lines || t };
  }

  function daysBetween(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / DAY); }

  /* Score one listing. Returns verdict + every reason, so the log can show the decision. */
  function evaluate(item, profile, today) {
    const log = [];
    const L = norm(item.title + " " + item.text);
    // Hard filters first: these end the evaluation, whatever the fit.
    if (item.deadline) {
      const d = daysBetween(today, item.deadline);
      if (d < 0) return { verdict: "skip", score: 0, log: [{ k: "filter", m: `Deadline passed ${-d} days ago (${item.deadline}).` }] };
      if (d < profile.minDays) log.push({ k: "warn", m: `Only ${d} days to the deadline. Below your ${profile.minDays}-day minimum.` });
    } else log.push({ k: "warn", m: "No deadline found. Check the original listing." });
    const locOK = !item.locations.length || item.locations.some((x) =>
      profile.locations.includes(x) || (profile.locations.includes("Gulf") && GULF.includes(x)) || (x === "Egypt" && profile.locations.includes("Cairo")));
    if (!locOK) return { verdict: "skip", score: 0, log: [...log, { k: "filter", m: `Location ${item.locations.join(", ")} is outside your list (${profile.locations.join(", ")}).` }] };
    if (item.minYears && item.minYears > profile.years + 2) return { verdict: "skip", score: 0, log: [...log, { k: "filter", m: `Asks for ${item.minYears}+ years. You have ${profile.years}. Too far to stretch.` }] };
    if (!profile.types.includes(item.type)) return { verdict: "skip", score: 0, log: [...log, { k: "filter", m: `It's a ${item.type}. You're not looking for those right now.` }] };

    // Weighted fit: each part explains itself.
    let score = 0;
    // Jobs are matched on role titles; fellowships and scholarships have no title, so match the field.
    const terms = item.type === "job" || item.type === "internship" ? profile.roles : (profile.fields || profile.roles);
    const roleHits = terms.filter((r) => has(L, r));
    const role = roleHits.length ? 35 : 0;
    score += role;
    const what = item.type === "scholarship" ? "Field" : "Role";
    log.push({ k: role ? "plus" : "minus", m: role ? `${what} match: ${roleHits.join(", ")} (+35).` : `No target ${what.toLowerCase()} in the title or text (+0).` });
    const skillHits = profile.skills.filter((s) => has(L, s));
    const sk = Math.min(30, Math.round((skillHits.length / Math.max(3, Math.min(profile.skills.length, 6))) * 30));
    score += sk;
    log.push({ k: sk >= 15 ? "plus" : "minus", m: `${skillHits.length} of your skills mentioned${skillHits.length ? ": " + skillHits.slice(0, 5).join(", ") : ""} (+${sk}).` });
    const missingLang = item.languages.filter((x) => !profile.languages.includes(x));
    if (missingLang.length) { score -= 20; log.push({ k: "minus", m: `Requires ${missingLang.join(", ")}, which isn't in your profile (-20).` }); }
    else if (item.languages.includes("Arabic")) { score += 15; log.push({ k: "plus", m: "Asks for Arabic. Fewer applicants qualify (+15)." }); }
    else score += 5;
    if (item.minYears) {
      const gap = item.minYears - profile.years;
      if (gap <= 0) { score += 10; log.push({ k: "plus", m: `Experience fits (${item.minYears}+ asked, ${profile.years} yours) (+10).` }); }
      else { score -= gap * 5; log.push({ k: "minus", m: `${gap} year(s) short of what they ask (-${gap * 5}).` }); }
    } else score += 5;
    if (item.locations.includes("Remote")) { score += 5; log.push({ k: "plus", m: "Remote (+5)." }); }
    score = Math.max(0, Math.min(100, score));
    const verdict = score >= 60 ? "apply" : score >= 35 ? "maybe" : "skip";
    return { verdict, score, log };
  }

  function run(items, profile, today) {
    return items.map((it, i) => ({ id: i, item: it, ...evaluate(it, profile, today) }))
      .sort((a, b) => ({ apply: 0, maybe: 1, skip: 2 }[a.verdict] - { apply: 0, maybe: 1, skip: 2 }[b.verdict]) || b.score - a.score);
  }

  /* Same columns as the Job Application Tracker on Gumroad, so rows paste straight in. */
  function toTrackerCSV(results, today) {
    const q = (s) => `"${String(s == null ? "" : s).replace(/"/g, '""')}"`;
    const head = ["Date found", "Opportunity", "Type", "Location", "Deadline", "Fit score", "Status", "Why"];
    const rows = results.filter((r) => r.verdict !== "skip").map((r) => [today, r.item.title, r.item.type, r.item.locations.join(" / "), r.item.deadline || "", r.score, r.verdict === "apply" ? "To apply" : "Review", r.log.filter((x) => x.k === "plus").map((x) => x.m.replace(/\s*\([+-]\d+\)\.?$/, "")).join("; ")]);
    return [head, ...rows].map((r) => r.map(q).join(",")).join("\n");
  }

  const api = { parse, evaluate, run, toTrackerCSV, daysBetween, has };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Opp = api;
})(typeof window !== "undefined" ? window : globalThis);
