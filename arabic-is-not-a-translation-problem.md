# Arabic isn't a translation problem

*Draft v1 for Esraa to edit. Written from the actual build of the Arabic RTL UI Kit.*

Most "Arabic support" I see in products is a mirror. Someone flips the layout, swaps the strings, ships it. It looks fine in a screenshot and feels wrong in the hand.

I found this out while building an Arabic-first UI kit in Figma. I assumed right-to-left meant reversing the order of things. It doesn't. It means deciding, component by component, what "start" and "end" mean, and then living with the consequences.

## Three things that surprised me

**1. Mirroring is not the same as designing.**
A toggle's "on" state moves to the left. A table's first column sits on the right. A back arrow points right. All of that follows from one rule, but a button with an icon, a text field with a trailing action, and a progress bar each need their own decision. A flipped layout gets the big shapes right and the small ones wrong.

**2. Arabic type needs more room than Latin type.**
Marks above and below the letters need vertical space. A line height that is comfortable in English clips Arabic. I ended up with a taller type ramp for Arabic and checked every component against it, not just the headings.

**3. The edge cases are where trust is lost.**
Numbers, currency, mixed English and Arabic in one line, a product name in Latin script inside an Arabic sentence. These are the places where text jumbles and users quietly decide a product wasn't made for them.

## Why this matters more with AI

AI products are text products. If the model's answer arrives in the wrong direction, with a citation chip on the wrong side and a confidence label that reads backwards, the interface undermines the answer before it's read. Trust, which is the central design problem in AI products, is partly a layout problem in Arabic.

That is why I'm building my AI work Arabic-first rather than translating it afterward. Start with the language that is hardest to get right and the rest gets easier.

## What I shipped

I turned the kit into a real product: it's on Gumroad, with the Figma file, tokens as variables for light and dark modes, and two sample screens. Shipping it taught me more than designing it did. Packaging, pricing and describing it to a stranger forced decisions I'd have skipped in a case study.

If you build for Arabic users and want to compare notes, I'd like to hear what you've seen break.

— Esraa Alaa
