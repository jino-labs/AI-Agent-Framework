# Story splitting reminder (auto-injected)

Split **vertically** — every slice stays demonstrable. Never split by layer ("frontend story" /
"backend story"), by team, or by phase ("design story" / "build story").

**SPIDR + workflow patterns:**

- **S**pike — carve out the unknown as a timeboxed investigation, leaving an estimable story.
- **P**aths — happy path first, then each alternate flow (card / PayPal / gift card).
- **I**nterfaces — by client or channel: web, then mobile, then API; one browser/locale first.
- **D**ata — one address format before international; one currency before many.
- **R**ules — basic validation first, then tax/discount/eligibility rules layered on.
- **Workflow steps** — one story per step, thinnest end-to-end path shipped first.
- **CRUD** — create/read/update/delete are frequently four stories, not one.
- **Defer performance** — make it work, then make it fast with the budget as criteria.

Each slice keeps its **own** acceptance criteria (copy the relevant scenarios — don't
cross-reference), gets its own ID, and points at the same parent Feature. Say explicitly
whether the original story is closed as replaced or promoted to a Feature.

Triggers to split: > 8 points · > ~10 scenarios · "and"/"or" in the title · doesn't fit the
sprint · multiple personas.
