# Interaction contract · revision 2

[Watch the 9-second concept](Theme-reveal.mp4). The film illustrates the same disclosure in both directions on the desk and a phone case. It does not demonstrate browser persistence, timing performance, input handling or application state.

## Motion has one owner

Use native transitions, keyframes and the Web Animations API on top of accessible primitives. Do not ship a general animation engine for these effects. Central time tokens are tap 90ms, feedback 120ms, panel 180ms, detail 220ms and theme 400ms. Enter with cubic-bezier(.2,.8,.2,1), exit with (.4,0,1,1), theme with (.45,0,.55,1). Prefer transform and opacity. Only theme reveal and a small receipt stroke warrant clipping or dash changes. Events and authorization never wait for animation.

### Theme switch

Expose one shared toggle with fixed accessible name “Dark mode” and aria-pressed. Sun and moon indicate the destination. The 44px target stays fixed through hydration. Render the explicit non-sensitive preference from a first-party cookie on the server. When unset, honor system preference via CSS before paint. An explicit choice wins over later OS changes. Scope preference to this device, not a customer or tenant ID. If storage is denied keep the session usable and avoid claims of persistence.

On activation capture the toggle center in viewport coordinates, including keyboard activation. Commit theme, color-scheme and all chart tokens together within a same-document View Transition. Scope the crossfade override to the theme operation. Reveal only the new root snapshot with circle radius 0 → hypot(max(x,W−x),max(y,H−y)). Both directions expand from the current control. Overlay portals inherit the root. Modal focus containment takes precedence. Do not capture restricted content across a change of account or authentication.

Persist the final choice independently of visual success. Coalesce rapid taps to the latest mode, cancel on viewport resize or unmount, clean up temporary classes on rejection or finish and skip snapshots if stale. Keep scroll, caret, drafts, filter state and open layers. Switch instantly on unsupported APIs, reduced motion, forced colors, background tabs or a failed snapshot. Validate on real hardware before enabling expensive clipping.

## Trigger ledger

| Trigger | Visible result and reason | Guard or reduced-motion path |
|---|---|---|
| Route committed | Underline translates 160ms to the new link. Focus heading. Keep main data immediately readable. | Snap on resize and reduced motion. No looping icons, title shrink or moving tap targets. |
| Tab activated | Underline changes on committed selection. Use manual Enter/Space activation for remote tabs. | Focus ring and selected tab stay distinct. No fetch on arrow focus. |
| Primary press | Tint for 90ms on pointer down. Keep geometry fixed. Restore on cancel. | Instant tint. No magnetic shift or scaling. |
| Same-cohort KPI changes | Change only altered digits one line over 180ms using fixed tabular width. Old and new visual glyphs hidden from assistive tech. | Render one final accessible value. Snap first load, grouping changes, critical counts, overlapping updates and reduced motion. |
| Inspect bucket | Snap marker to an actual interval. Fade tooltip 100ms within plot bounds. Tap locks inspection. | Arrow keys, Home, End and Escape, plus table alternative. No synthetic samples. |
| Search requested | Command/Ctrl+K or visible search opens one named palette with 120ms opacity and 4px travel. Phone search enters from the bottom. | Ignore IME and editable targets. Focus on mount, restore trigger on Escape. |
| Open filters | Popover opens 120ms from computed placement. Sheet at narrow widths. Apply resets cursor and announces matching count. | Preserve draft on resize. Escape cancels. No animation on reduced motion. |
| Focus or hover a row | Background tint for 90ms. Pointer stays native. Selection gets an edge and an expanded-state attribute. | Keyboard equivalent and independent focus outline. No elevation for passive records. |
| New results | Keep previous data visible and marked busy. Replace committed rows together over 120ms. Hold live reordering while focused. | Reject old responses. Offer a count to bring in new items. Never collapse page height to zero. |
| Open detail | Wide nonmodal inspector reserves its column once, enters 12px over 180ms. A narrow modal Sheet uses scrim and focus containment. | No live width tween. Close returns to row or list fallback. Reduced motion snaps. |
| New case event | Add one 120ms node and connector when committed in sequence. | No replay after re-fetch. Preserve reading position. No animation for imported history. |
| Receive message | 6px rise over 140ms only at tail. Otherwise expose unread count. Typing appears only during known generation. | No forced scrolling. Use a static status after 4s or throughout reduced motion. |
| Start a write | Guard duplicates before dispatch. Retain label width. Replace with progress copy on acceptance. | No timer success. Keep retry identity. On uncertain results show a persistent case status. |
| Verified effect arrives | Draw normalized SVG tick over 180ms next to exact receipt text. Announce once. | Static icon on reduced motion. Acknowledged intent, payment conversion and final delivery remain different events. |
| Low-risk notice | Up to three offset 4px, enter 120ms. One readable notice on mobile, clear of safe area. | Pause on focus or hover. Provide close. Never hide a failure behind a toast. |
| Initial load exceeds 150ms | Use geometry-matched static placeholders, crossfade 100ms when ready. | Set busy once. No shimmer loop or re-skeleton on background refresh. |

## Operational state rules

**Claim.** “Review next case” opens context. “Take over case” requests ownership. Keep reply disabled until assignment commits. A conflict lists the current owner and a refresh option. A claim does not send the suggestion. On release revalidate pending operations and newer messages, clear superseded advice and require explicit resume. Never resume on route change. A dispatched write can still complete while paused.

**Customer.** Choose a slot → show local date, zone and edit option → independently confirm → show pending → wait for verified carrier evidence. On definitive unavailability remove the obsolete choice and offer refreshed times. A timeout cannot follow the definitive rejection path. Keep “Stop messages” reachable during all open stages. Apply withdrawal locally immediately. No animated farewell, automatic retry or promotional interstitial.

**Failure states.** Empty import links staff to intake health. Filtered empty offers reset. Stale data retains the last successful timestamp. Distinguish offline, access denied, validation, throttled, rejected and ambiguous outcomes. A retry must preserve identity. Unknown eligibility, cost and timestamps use explicit unavailable copy. No metric should become zero on a transport error.

**Input and runtime.** Native pointer throughout. Crosshair only on inspectable chart plots for fine pointers. No animated cursor, decode, drag-only actions, swiping away drafts, pinned scroll, parallax or WebGL. Keep text selectable and do not override browser affordances. Treat mobile keyboard resize and safe areas as layout inputs. Respect live prefers-reduced-motion changes. Cancel animations, observers, timers, event subscriptions and any pending frames when superseded. Do not run idle frame loops. Profile 16.7ms frame budgets on a 60Hz phone and desktop. A recorded video cannot pass this check.
