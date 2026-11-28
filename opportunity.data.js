/* Sample profile and listings. All organisations are fictional. Deadlines are days from today,
   so the demo never goes stale. `expect` is the hand-labelled verdict used by the evals. */
(function (root) {
  const PROFILE = {
    name: "Sample profile",
    roles: ["product designer", "ux", "ui designer", "product builder", "growth"],
    skills: ["figma", "design system", "user research", "prototyp", "rtl", "arabic", "automation", "n8n", "ai", "landing page", "a/b", "copywriting", "fintech"],
    fields: ["design", "product", "digital product"],
    locations: ["Cairo", "Remote", "Gulf"],
    languages: ["Arabic", "English"],
    years: 2,
    types: ["job", "internship", "scholarship"],
    minDays: 7
  };
  const L = [
    { d: 21, expect: "apply", text: `Product Designer (Arabic-first fintech)
Nakhla Pay · Riyadh, Saudi Arabia · Full-time
We're building payments for small merchants. You will own flows end to end in Figma, extend our design system, run user research with merchants, and design RTL interfaces. Arabic and English required. 2+ years experience. Bonus: fintech, AI features.` },
    { d: 30, expect: "apply", text: `Product Builder, Growth
Kitab Labs · Remote
Ship small AI features and landing pages fast. Prototype with AI tools, set up automation (n8n or Zapier), run A/B tests, write copywriting for onboarding. 1-3 years experience. English.` },
    { d: 14, expect: "apply", text: `UX/UI Designer, AI Hub
Orbit Consulting · Cairo, Egypt
Design AI-driven products: user research, prototyping in Figma, design system work. Arabic and English. 2 years experience.` },
    { d: 45, expect: "maybe", text: `Senior Product Designer
Falcon Mobility · Dubai, UAE
Lead design for a ride app. Figma, design system, mentoring. 6+ years experience. English.` },
    { d: 10, expect: "maybe", text: `Marketing Specialist (B2B SaaS)
Sahm Cloud · Cairo
Own our content calendar, landing page tests and email. 2 years experience. Arabic and English.` },
    { d: -5, expect: "skip", text: `Junior Product Designer
Nile Health · Cairo
Figma, user research, prototyping. 1 year experience. Arabic and English.` },
    { d: 20, expect: "skip", text: `UX Designer
Brightline Retail · London
Hybrid in London. Figma, user research, prototyping. 3 years experience. English.` },
    { d: 25, expect: "skip", text: `Principal Designer, Design Systems
Atlas Bank · Riyadh
Own the bank's design system across 12 teams. 10+ years experience. English and Arabic.` },
    { d: 60, expect: "apply", text: `Media & Design Fellowship 2027
Masar Foundation · Remote
A 6-month paid fellowship for designers working on Arabic digital products. Research, prototyping and a public final project. Arabic and English. Deadline below.` },
    { d: 40, expect: "skip", text: `Produktdesigner:in (UX/UI)
Kraft GmbH · Berlin, Germany
Figma, design system, user research. German C1 and English required. 3 years experience.` },
    { d: 18, expect: "maybe", text: `Data Analyst
Wadi Analytics · Remote
SQL, dashboards, Python. 2 years experience. English.` },
    { d: 4, expect: "apply", text: `UI Designer (contract, 3 months)
Qamar Studio · Remote
Arabic RTL UI for a banking app in Figma, design system tokens, prototypes. Arabic and English. 1+ years experience.` }
  ];
  function listings(parse, today) {
    const t = Date.parse(today);
    return L.map((x) => {
      const dl = new Date(t + x.d * 86400000).toISOString().slice(0, 10);
      const it = parse(x.text + `\nDeadline: ${dl}`);
      it.expect = x.expect;
      it.org = (x.text.split("\n")[1] || "").split("·")[0].trim();
      return it;
    });
  }
  const api = { PROFILE, listings };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.OppData = api;
})(typeof window !== "undefined" ? window : globalThis);
