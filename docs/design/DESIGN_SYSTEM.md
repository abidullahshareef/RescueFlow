# RescueFlow · revised design contract

**Revision 2 · for approval.** [14 visual boards](Design-review-v2.pdf) · [Theme reveal study](Theme-reveal.mp4) · [Interaction rules](INTERACTION_SPEC.md) · [Source registry](COMPONENT_RESEARCH.md) · [Verification](../quality/COMPONENT_VERIFICATION.md).

These are static design artifacts. Example records, brand marks, times, carrier outcomes and counts are synthetic. The animated reveal illustrates intended timing. The original [boards](Review.pdf) and [film](motion.mp4) remain available as review history. Both Obsidian Dark and Precision Light are mandatory from the first shared component through the last portal.

## Design critique and corrective decisions

| Earlier choice | Operational problem | Replacement and test |
|---|---|---|
| Four equally weighted KPIs, four decorative traces and a donut | Seven competing shapes without a clear indication of urgency. The trend lacked a visible population. | Show one rate with numerator, eligible count and intake distribution. Lead the action area with the next cutoff. A shift lead should identify the next case and time without hovering. |
| Repeated page names in rail, breadcrumb and title | Permanent navigation used a quarter of the work area with the first rows below the fold. | Five destination links share one header. Move secondary controls to Settings or More. Spend horizontal space on actual review causes, ownership and cutoff. |
| Three identical review badges and waiting duration | A longer wait can have a later deadline. Nothing distinguishes a missing landmark from an identity dispute. | Each row pairs carrier exception with a specific human decision. Show a deadline only when known. Keep age in the shipment list. |
| Agent suggestion styled like a message | Advice could be mistaken for something sent or for carrier evidence. The claim action was remote from its explanation. | Separate authored messages, signed-in operator controls and a sourced AI draft. Group the owner, consequences and claim action. Challenge with a competing claimant and a stale draft. |
| A straight path from selection to success | No visible uncertainty. STOP was a text hint. | Review, waiting, expired choice and verified receipt are separate customer states. A reachable Stop messages control survives disabled composition. |
| A single cool palette, identical rounded containers, animated pointer | Hierarchy depended on decoration. No daylight use case. | Warm daylight paper with ink actions, layered charcoal at night. Consistent geometry, serif headings, tabular numerals, rules between related facts and native pointing. |

## The work surface

**Board map.** Pages 1–2 show the desk, 3–4 the filtered queue and inspector, 5–6 the operator view. Pages 7–10 and 11–14 trace tablet and mobile use in light and dark, including the unavailable branch. The private customer case ending 0274 is a different record from the operator case ending 0193. RescueFlow is the staff product. Dellivery is the proposed customer-facing service name from the brief. Final naming and marks need client approval.

**Desk.** A single ruled area joins the measured cohort and the immediate work. The lead action opens the earliest eligible unclaimed case for inspection. No write occurs. Sort known urgent cases by cutoff, then by waiting time and stable ID. Separate unknown cutoffs for verification. Do not treat unknown as plenty of time. Show the data timestamp, timezone and active filter scope. Review counters can overlap. Never sum unassigned and uncertain counts. If a filtered view contains no eligible work, replace the CTA with the reason and offer reset. Surface critical outages or pending suppression failures above routine work.

**Measurement.** The illustrative half-open intake cohort spans 06:30–14:30 IST, with status as of 14:32. 836 confirmed reattempts divided by 1,248 eligible NDRs rounds to 67.0%. The chart shows counts by intake time, with a solid confirmed subset and hatched remainder. Each bucket represents 10 minutes on the two larger examples and 20 minutes on phone. Combine counts before calculating a rate. Zero and unknown are distinct. Show exact intervals, counts, denominators, units and comparison age via pointer, keyboard, tap and a table. No smooth interpolation. Recovery never implies delivery. Keep all remaining [PRD indicators](../product/PRD.md) below the queue or in the matched analytics view.

**Backend prerequisites.** The current proposal does not establish carrier deadline availability, a cutoff sort key, review ownership filters, grouped eligible bucket counts, exact result totals or durable source links for model drafts. Confirm these in the service models before enabling corresponding controls. When no authoritative cutoff exists, show “Cutoff unknown”, order by verified age and omit deadline promises. With cursor-only data show previous and next without invented page totals. If the recommendation cannot point to a permitted source, withhold it. Mask shipment references according to authorization. Full illustrative identifiers in staff boards assume an entitled operator.

**Density.** At 1440 use 56px gutters, a 76px navigation bar and a 1328px work area. The desk has an approximately 2:1 data/action split. A selected shipment takes a 512px inspector and compresses the list to two lines per record. The inbox opens a dedicated thread with carrier evidence next to it. The inbox list remains one Back action away. At 768 use 32px gutters, compact menu, urgent strip above distribution and four columns. At 375 use 16px gutters, summary first, single-column rows, bottom search and work actions. The bottom bar gives way to the focused task. At 320 and 400% reflow stack further, allow text growth, avoid screen clipping and avoid relying on swipe. Screens are scrollable in implementation. The boards represent selected views.

## Semantic color tokens

Use CSS variables at the document root. Apply the selected theme to document controls, overlays, focus, native controls, charts, SVG, legends, empty states, drag previews and browser chrome. No component-local theme palettes. Semantic colors have text, shape or pattern equivalents.

| Token | Obsidian Dark | Precision Light | Usage |
|---|---|---|---|
| --canvas | #111312 | #F6F5F0 | Main plane |
| --navigation | #101211 | #FCFBF7 | Fixed chrome and mobile action bar |
| --surface | #181B19 | #FFFEFA | Inspector, forms, chart and popover |
| --hover | #212622 | #ECEDE6 | Hover and secondary wells |
| --selection | #2C3429 | #E8F3D3 | Selected row and customer text bubble |
| --ink | #F1F2EB | #1A201C | Main text |
| --secondary | #C3C9BF | #3F4840 | Supporting copy |
| --muted | #A1A99F | #596357 | Timestamps and annotations |
| --divider | #343933 | #D6D9CE | Decorative rule only |
| --field-edge | #838C81 | #778071 | Required input boundary on surface |
| --primary | #C1F472 | #202820 | Primary action |
| --on-primary | #172008 | #FAFCF5 | Primary label |
| --primary-hover | #CEF98E | #314033 | Hover |
| --primary-down | #AFDF63 | #121A12 | Pressed |
| --lime / --on-lime | #C1F472 / #172008 | #C1F472 / #172008 | Small brand highlight with deep lettering |
| --focus | #C1F472 | #385F27 | 2px ring outside 2px surface gap |
| --chart-confirmed | #B7E871 | #517638 | Confirmed subset, non-text |
| --chart-remainder | #424A41 | #CED5C7 | Always pair with --muted hatch and outline where needed |
| --attention / --attention-bg | #FFB280 / #37281F | #A04115 / #FBE9DB | Deadline or uncertainty |
| --verified | #82D5B0 | #18674B | Proven effect or carrier record |
| --advice / --advice-bg | #CDC0FA / #25232F | #58438E / #EFECF9 | Model draft and provenance |
| --failure / --failure-bg | #FFA6A5 / #381E20 | #92272D / #FBE9E8 | Permanent rejection, destructive action |
| --pending | #C3C9BF | #3F4840 | Clock plus visible status |
| --scrim | #050705B8 | #17201659 | Blocking overlay only |
| --shadow | 0 6px 20px #00000030 | 0 2px 3px #322D1810 | Elevated panels |

Precision Light relies on an off-white ground, white work paper, daylight shadows, dark ink actions and olive chart marks. Lime becomes a pale wash on selected records. Obsidian uses surface separation, thin highlights, sparse chartreuse and a luminous primary action. The advice plane remains a separate hue in both. Exclude glow, glass, decorative textures and gradients. The chart hatch encodes a category.

## Typography, composition and component constraints

- Display uses [Newsreader](https://github.com/productiontype/Newsreader) 500 for human-readable titles. Desktop 56/62, tablet 46/52, phone 40/46. Sections 32/38 and 28/34. Optical tracking −0.02em only for Latin display. Headings never wrap across a critical action.
- Geist Sans 450–600 handles controls and text. Default 15/22, table 14/20, messages 16/24. Main rate 68/76 desktop, 49/56 phone, tabular figures. Geist Mono 500 for AWB, time and machine counts at 13–16px. Uppercase metadata 11–12/16 with 0.08em spacing is supplementary. Essential labels remain 14px or larger when practical.
- Self-host authorized subsets with metric-adjusted fallbacks. Noto Sans Devanagari and Noto Sans Tamil at natural letter spacing and 1.6 line height. Never synthesize Latin small caps on other scripts. Fit long addresses and local date formats without clipping accents. Use locale tags on messages.
- 4px base step, 8px internal rhythm, 16px standard inset, 24–36px between groups, 40–56px to distinguish major sections. Use 6px corners on row selection, 8px on buttons, 10–12px on raised work areas and 14px on customer bubbles. Reserve circular shapes for identities and status marks. Use Lucide 18–22px at approximately 1.75 stroke. Label independent icon controls.
- Minimum target 44×44 CSS px including invisible non-overlapping padding. Controls with visible height 40–42px still reserve 44px. Rows 60px default, 76–80px with stacked metadata. Expand with zoom. Body text 4.5:1, large text and necessary graphical information 3:1. Retain native forced-color support. Never fade essential copy to signal disabled state. Explain prerequisites.
- Use actual links for navigation, native buttons for commands, fieldsets for grouped forms, split-pane landmarks for simultaneous work and modal semantics only for blocking overlays. Message bubble alignment is supplementary to named sender and time. A suggestion is a labeled aside with source, freshness, edit path and explicit “Not sent” state.

## Approval boundary

Review the typography and action hierarchy, the desktop inspector versus phone workflow, and the distinction between proposed, pending and confirmed. No application work until approval. [Verification](../quality/COMPONENT_VERIFICATION.md) must follow implementation. Icons use the [Lucide license](LUCIDE-LICENSE.txt).
