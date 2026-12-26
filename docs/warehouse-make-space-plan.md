# Make space · Warehouse workflow and UI plan

**Status:** The base workflow and three-level suggestion search are implemented in the local Make Space branches. The wireframes use illustrative shelf contents.

The [pre-implementation audit](warehouse-make-space-audit.md) records verified inventory behavior, the AE1 replay, and the release checks for worker access.

The local build puts every worker recommendation in **Suggested moves** and shows up to four at once. New starts are controlled by `MAKE_SPACE_ENABLED`. Turning it off preserves open jobs and admin recovery.

## 1. The daily routine

Make space helps the worker free whole shelf slots for incoming cartons. Checking for useful moves is part of the daily routine, around packing, deliveries, and returns. The app ranks the available suggestions and the worker chooses when to do one. The shortlist can refill as often as stock allows. A day with zero suitable moves is a valid outcome.

Each job starts with **one source slot** and a plan for all its recorded contents. A plan uses **one or two already occupied destinations**. The worker records each destination as the stock is placed. A job can stop partway with the moved quantities saved and the rest accounted for. The app counts a slot as freed only after the recorded source is empty and the worker confirms it is physically clear.

## 2. Pages and UI elements

| Role | Location | Change | Purpose |
| --- | --- | --- | --- |
| Worker | **My work → Active orders** | Use the action count and the existing packing, delivery, and return cards | Find orders that need the worker's action |
| Worker | **My work → Make space** | Show **Continue move**, **Suggested moves**, and **Move history** | Start, resume, or review a shelf move in one place |
| Worker | **Move details** | Show review, placement, final shelf check, and receipt | Follow the route and verify the slot was freed |
| Worker | **My work → Recent orders** | Show recent packing, deliveries, and completed returns | Find order activity the worker already recorded |
| Admin | **Inventory → Movements → Make space** | Show **Needs attention**, **Open work**, and **History** | Track the daily check, jobs, and exceptions |
| Admin | **Move details** | Open a responsive dialog from the job row | Inspect placements or resolve an issue |

The **Active orders** badge counts actionable orders. The **Make space** badge counts the cards currently offered and uses **In progress** when the worker has a move under way. A started move retains its exact step when the worker switches tasks or leaves the browser.

## 3. Worker · My work and suggestions

Opening **Make space** loads the current shortlist. Show one level at a time, under **Suggested moves**. Use **Nearby moves**, **Larger or farther moves**, and **Split moves** to describe the routes. The worker starts every new move from a card in this list.

```text
My work
Active orders  2     Make space  4     Recent orders

Suggested moves
Nearby moves

Free F3-AE1
3 × 100yd rolls to F6-AE1
[ Review move ]  [ … ]

Move history
```

Show the source label first, then the destination and quantity. For a split, show both destinations and their allocations. Show exact quantities and units by SKU in review, including larger Level 2 moves. Use **Review move** as the primary card action. Put **Hide for today** in the overflow menu and offer **Undo**.

```text
Suggested moves
Split moves

Free A4-AE1
8 rolls across 2 stops
5 to A5-AE1 · 3 to A7-AE1
[ Review move ]  [ … ]
```

- **Continue move** takes priority when a move is active or paused. Show the source and the next physical action, including the final shelf check if it is due. A job sent for admin review offers **View issue**. Move details and receipts link back to **Make space**.
- **Hide for today** applies to the source for that worker across all three levels until midnight Dubai time. Undo restores eligibility on the current inventory. **Doesn’t fit** uses the existing fit history to exclude a matching failed placement. A different allocation can still qualify.
- **No suggested moves right now** means all three searches ran successfully and no route qualified. Show **Today’s suggestions are hidden** when hiding accounts for the empty list. Use a loading state while refreshing and a retry message when the check fails. Offline, keep saved move progress visible and ask the worker to reconnect before acting on suggestions.
- Record the first successful daily check when the worker opens **Make space**, including its time and whether suggestions were available. Loading the tab badge alone leaves that daily check untouched.

## 4. Worker · Review and carry out a move

**Review.** Show the large source label and the destination list in move order. Each stop shows the ribbon name, distinguishing details such as width and color, SKU, quantity, and unit. Together the stops specify everything expected at the source. The short instruction is **Check there is room and each ribbon will stay easy to find and pick.** When the estimate exceeds nominal capacity, identify the destination in that instruction so the worker knows where to check first. The primary action is **Start move**. Fit percentages stay in the planning logic.

```text
← Suggestions
Review move · Free A4-AE1

A5-AE1   5 rolls · Satin Ribbon · 25 mm
A7-AE1   3 rolls · Satin Ribbon · 15 mm

Check there is room before moving the stock.
[ Start move ]
```

**Start.** Revalidate the reviewed source, exact destinations and quantities, stock fingerprint, and worker permissions on the server before the worker lifts any stock. Recheck holds, fit history, and today’s hides for that source. Claim the source and destinations in the transaction that saves the job. A still-valid reviewed route can start if another source or alternative destination now ranks higher. If its own stock or eligibility changed, ask the worker to review an updated route or return to the shortlist. Show the reason when available, such as **A7-AE1 is now empty** or **Stock in A4-AE1 is reserved for an order**. When a destination appears empty on the shelf but is still recorded as occupied, report a stock difference before placing anything there.

**Move.** One destination is active at a time. Keep the full source and current destination labels visible at the top. Show the items due for that stop, with one main action for the whole stop. Once saved, show the actual receipt, such as **5 rolls saved in A5-AE1**, and advance to the next stop. Keep saved placements, the amount still in the source, and the next action visible. Each saved receipt has **Report wrong slot or quantity** in its details.

```text
← Back to Make space
Free A4-AE1

Saved in A5-AE1   5 rolls
Still in A4-AE1   3 rolls

Take to A7-AE1
3 rolls · Satin Ribbon · 15 mm
SKU RIB-SAT-15-WHT

[ Confirm placed in A7-AE1 ]
[ Report a problem ]  [ Pause move ]
```

**Finish.** Once the ledger shows zero at the source, show **Check A4-AE1 is empty** with the list of saved destinations. The worker presses **Confirm A4-AE1 is empty** after looking at the shelf. The result is **A4-AE1 is free**, its recorded destinations, and **Back to Make space**, where the next shortlist starts checking from Level 1. If extra stock remains, **Report stock difference** keeps the slot out of the available-empty count and sends the discrepancy to the admin view. If the worker leaves during the final check, the job resumes at that step.

```text
Check A4-AE1 is empty

Saved   A5-AE1 · 5 rolls
Saved   A7-AE1 · 3 rolls

[ Confirm A4-AE1 is empty ]
[ Report stock difference ]
```

**History.** Move history in **Make space** shows the source, destinations, closing time, and outcome for the worker's recent jobs with recorded placements. Opening a job gives exact SKUs and quantities, including any verified corrections. A worker who discovers a problem later can report it from the placement receipt for admin review.

## 5. Worker · Handling real shelf conditions

Use one **Report a problem** sheet on phones and a compact dialog on desktop. Its options match situations the worker can identify on the shelf.

| Situation | What the worker sees and does | What the app records |
| --- | --- | --- |
| Space is too tight or a size would become hard to identify | **Doesn't fit** → leave any unplaced stock at the source and review another eligible destination or close the move | The failed placement and any earlier confirmations. Adjust unused claims when the route changes or all stock is accounted for. |
| Only some stock was placed | **Only some fit** → put the unplaced stock back in the source, then enter the exact quantity placed for each SKU. Enter zero explicitly if none of a SKU was placed. | The actual placement and the stock still at the source. Offer another route when one fits, or **Close move · Slot still occupied**. |
| Quantity, SKU, or condition differs | **Stock differs** → select the affected item, report what was found, add a note if helpful | The discrepancy and prior placements. The job appears as **Needs attention** for an admin. Reporting never posts an inventory count correction. |
| Worker recorded the wrong slot or quantity | **Report wrong slot or quantity** from the saved placement. Show what was recorded and ask what actually happened, with an option to say the physical location is uncertain | An issue linked to the original receipt. Protect affected stock on open jobs and ask an admin to verify the correction. For closed jobs, check subsequent inventory activity before applying any correction. |
| Worker needs to switch to an order | **Pause move** after recording each placement and returning any unplaced stock to its source. Resume from **My work** when ready. | Save the last verified step and release the routine claims on stock and destination space that the job no longer needs while paused. Recheck the route on resume. |
| Phone disconnects during a save | Keep prior saved placements visible. Show **Checking the A7-AE1 save** and **3 rolls reported placed. Leave them in A7-AE1.** The attempted batch has its own pending state while the app checks. | Recover the server result on reconnect. Show the saved receipt if it went through. If it did not, ask the worker to verify what's physically there and retry the same confirmation. Keep the affected claims until the outcome is known. |
| Worker starts the job and decides to leave the slot as it is | **Close move** → confirm that all stock is still in its original locations | The job closes and releases its claims. If a placement was already saved, use the partial placement flow. |

If a destination must change, recalculate the remaining items only. Previously confirmed placements stay in the receipt. A replacement plan covers the whole remaining source and keeps the job to at most two destinations that actually receive stock. The job can close as **Slot still occupied** once all remaining stock is confirmed back in the source. Unaccounted-for stock goes to **Needs attention**.

**Pause and resume.** A safe pause means every roll is at a known, recorded location and any pending save has been checked. Let orders, returns, and receiving use that verified stock or space while the job is paused. If the source is recorded empty and still needs a physical check, keep its availability hold until the check is complete. On resume, claim the current route again. If an order now needs some of the source stock or a destination has emptied, offer a new eligible route or close with the actual result. If other warehouse work has already emptied the source, close the move without counting it as a slot freed by this job. Leaving the page, losing connection, or going idle leaves the last claims in place. Surface an unattended move for admin review, and release uncertain stock only after someone verifies where it is.

For example, A5-AE1 already has 5 rolls from the move and only 1 of the next 3 rolls fit in A7-AE1. After the worker returns 2 rolls to A4-AE1 and confirms the one placement, the recovery screen shows:

```text
Free A4-AE1

Saved in A5-AE1   5 rolls
Saved in A7-AE1   1 roll
Still in A4-AE1   2 rolls

No suitable route for the remaining rolls.
[ Close move · Slot still occupied ]
```

## 6. Admin · Tracking inside Movements

Today, Inventory → Movements is a ledger of individual inventory events with date and type filters and search that includes the actor. Add a view switch, **All activity | Make space**, inside that existing page. Keep individual placements in All activity as ordinary `MOVE` events. Make space reads the linked jobs, so a paused move or a reported issue can appear before its first ledger entry.

```text
Inventory → Movements
All activity    Make space

Needs attention
D1-AE1 · Expected 3 rolls, found 2 · Ahmed    [ Review issue ]

34 empty shelf slots now      2 slots freed today
Ahmed checked at 10:18 · Suggestions available at the time

Open work
C2-AE1 · 4 rolls saved in C5-AE1 · Ahmed · In progress

History
[ Worker: All ] [ Result: All ] [ Date: Today ] [ Search slot or SKU ]
A4-AE1 · A5-AE1 and A7-AE1 · Ahmed · Slot freed
```

- Put **Needs attention** first when there are unresolved issues. Show the source, concrete reason, worker, and **Review issue**. Use copy such as **Expected 3 rolls, found 2** or **Placement in A7-AE1 needs verification**. Include unattended moves that are still holding stock and keep issues visible until resolved, including those from closed jobs or earlier days.
- **Daily check** shows the last successful check for the worker, such as **Checked at 10:18 · No moves suggested**, **Checked at 10:18 · Suggestions available at the time**, or **No check recorded today**. Use the warehouse's local day. Loading or connection failure shows an unknown state until the server responds.
- **Empty shelf slots now** counts shelf slots recorded as empty and available in the selected warehouse, excluding held, inactive, and floor locations and any source awaiting final confirmation. **Slots freed today** counts confirmed jobs in the warehouse's local day. A freed slot may already have been refilled, so the two figures answer different questions. Both are planning figures without daily targets.
- **Open work** and **History** have one row per source job. Use a table on desktop and stacked cards on mobile. Show the source, saved placements or planned next stop, worker, latest activity time, and status. In History, filter by worker, result, date, and slot or SKU. Keep open jobs and unresolved issues visible across history date changes. Avoid listing the same unresolved job again under Open work.
- **Move details** opens from a row. Its header shows source, worker, and status. The details show the original route, what was placed where and when, what remains, and any reports or resolutions. Link placement entries to their existing ledger records and locations.
- **Review issue** shows affected SKUs, reported versus recorded quantities or locations, confirmed placements, and protected stock. The admin verifies the shelf and checks any later reservations, picks, returns, or stock changes on the affected locations before using **Resolve issue**. Apply a verified count correction or a linked location correction under the job's protection and show it alongside the original receipt. Release the relevant claims once the locations are accounted for. Routine moves need no approval.

## 7. Search levels and ranking

| Level | Rule | Worker label |
| --- | --- | --- |
| 1 | One occupied destination within four numbered shelf positions. At most 20 recorded units in the source. | **Nearby moves** |
| 2 | One occupied destination anywhere in the same shelf unit. Larger sources are eligible under the current single-destination fit rules. | **Larger or farther moves** |
| 3 | Two occupied destinations in the same shelf unit, with at most 20 recorded units in the source. Assign whole units of each SKU to each destination. | **Split moves** |

**Eligibility.** Start with an occupied, active shelf in AE1 and plan to move all recorded stock from that source. Keep every destination on the same shelf unit and already occupied. Exclude floor locations, inconsistent count or volume data, order and return holds, and slots claimed by another move. Estimate each destination using its current occupancy and the recorded CBM of the incoming units. Keep the agreed ceiling of **110% of nominal slot CBM** for this workflow. The worker checks actual fit before placing stock.

**Search.** Read the inventory and holds once per recommendation refresh and group eligible shelves by unit in the backend. Run Level 1 first. If it has zero eligible offers for the worker, run Level 2. Run Level 3 only if both one-destination searches come back empty. Check combined capacity before trying a split, then test whole-unit allocations across that pair. If fit history rejects the first allocation for a pair, continue the bounded search for another allowed allocation. Apply personal hides and matching fit failures before choosing a level. Recheck from Level 1 after completion and when inventory or holds change.

**Ranking.** Within a level, prefer fewer units to carry, fewer new SKU locations, and shorter travel. Use the source label as a stable tie-breaker. At Level 2, when candidate routes compete for a slot, briefly simulate each competing choice within that shelf unit. Prefer the choice that leaves more of the other currently eligible sources with a one-destination route, then apply the usual ranking. In the AE1 replay, D10 → D6 kept D5 → D13 available. Using D6 for D5 first left D10 without a route.

**Shortlist.** Offer one route per source and only keep cards whose source and destinations are distinct from every earlier card in the shortlist. Show **up to four cards** from the first nonempty level. Refresh after a completed move, a hide or undo, return to the tab, and the normal stock refresh. Return the level, list, and empty state together. The badge derives its count from the returned cards. A later level becomes visible when the earlier level has zero eligible offers.

**Scope.** The three levels cover worker recommendations for clearing one source. Cross-unit consolidation and chains that rearrange several shelves belong to the admin inventory workflow for this release.

## 8. Backend and inventory safeguards

- Save a Make space job with its warehouse, source, owner, version, SKU-and-unit plan, destination steps, claims, confirmed placements, and exception history. Suggestions are transient until **Start move**. Save the daily check separately per worker and warehouse day, and store fit reports for the affected placements.
- Give workers permissions scoped to their own plan and approved SKU/location quantities. Use the existing admin authorization for adjustments, corrections, and dispute resolution. Keep the same warehouse scope on reads and writes.
- Reuse the existing inventory ledger. Use one validated transactional write path for moves. Reject a positive-quantity stock row with zero or invalid CBM and leave the row intact. Check for inconsistent SKU, row, and slot volumes before starting. Use a consistent CBM basis for capacity checks and the saved stock and occupancy changes. Every confirmed placement atomically debits source, credits destination, updates occupancy, writes a linked `MOVE` event, and advances the job. The SKU's total quantity across the warehouse stays the same.
- Use a shared guard on the slot records to claim the source and destinations together. Reservation and picking paths skip active move claims and present other locations when available. Receiving, returns, stock adjustments, count corrections, stock clears, manual moves, and slot renames, deactivation, deletion, and CBM edits all honor the same guard. Occupancy rebuilds use a guarded recalculation per slot and report any held locations skipped. Existing reservations and capacity holds take precedence before a move starts. Keep pending final source checks unavailable for put-away.
- Enforce writes against the current job version. Give each placement attempt a stable ID so the client can recover its authoritative result and retry the same confirmation without duplication. Keep the exact stop and claims across refresh, sign-out, and phone changes. A worker handles one physical move at a time. A late request cannot record a placement on a paused, replaced, or closed route.
- Use a task-scoped admin reconciliation action for held stock. Under the same guard, recheck inventory activity since the original report, record the verified outcome and any linked corrective entries, and release only claims that the verified outcome resolves. An inventory change made after a closed job's placement may require reconciling current stock and allocations before correcting the location.

## 9. Implementation order and release checks

### Read-only baseline

The December 12, 2026, 11:55 a.m. Dubai snapshot had **35 empty AE1 slots**. With G10-AE1 hidden for Test Worker, both a four-card list and a six-card list freed **17 additional slots** with the staged search and competing-route ranking. The replay recalculated after each placement and completed with **52 empty slots** under either display limit.

| Cards at once | Nearby slots freed | Wider slots freed | Split slots freed | Empty slots at the end |
| --- | ---: | ---: | ---: | ---: |
| Four | 4 | 12 | 1 | 52 |
| Six | 4 | 12 | 1 | 52 |

Use four as the first display limit. The six-card run showed more wider moves at once, with the same final capacity on this snapshot. Use this replay as a comparison for the planner. The live counts change as stock is sold, received, or moved.

The implemented planner matched that result in a fresh read-only replay at 12:41 p.m. Dubai time on December 12. It found four nearby moves, 12 larger or farther moves, and one split. The local phone walkthrough also completed all three levels and verified the stale-route refresh.

### Code and warehouse review

- The existing planner already reads AE1 shelf eligibility, holds, unit CBM, and one- or two-destination allocations. The current automatic flag combines distance and source size restrictions with split eligibility, and the overview still caps the automatic list at six. Extract separate search modes so the nearby pass ends before the broader one begins. Run split calculations only when the first two passes are exhausted. Reuse the same planning function for the overview and daily check.
- Today **Start move** compares the reviewed fingerprint with the best automatic and manual routes for that source. A new better-ranked destination can make a still-valid review fail. Revalidate the exact reviewed route and its own stock, preserving the start request ID and transaction. Keep the old slot-picker contract through any staggered local preview update, then retire it from the worker flow.
- The current split helper returns its first feasible allocation before checking fit history. A test pair fit both 3 + 1 and 2 + 2, but rejecting 3 + 1 caused the planner to return an empty result. Apply the matching fit check during allocation selection so 2 + 2 can still qualify within the existing 20-unit split bound.
- The existing job code covers placement quantities, pause, claim release, and the final physical shelf check. Preserve those boundaries when the discovery flow changes. The Make Space integration suite passed all 11 reported tests during this review, including a competing reservation, a lost response, and recovery of a partial split.
- The AE1 replay represents available work on one inventory snapshot. The 17 moves involved **443 recorded unit movements**, including **373** at Level 2. The largest Level 2 source had **47 units**, and eight moves included a destination estimated above nominal capacity. Keep quantities and the named shelf fit check visible. Let the worker fit consolidation around order work and use the admin open-slot count to plan for incoming cartons.

### Build order

1. **Backend planner.** Refactor the existing route search into shared single-destination and split evaluation. Run the first applicable level against one snapshot. Apply the Level 2 competing-route comparison before selecting up to four compatible cards. Keep the level and route list in the existing overview response. Reuse the job, check, and movement records.
2. **Route validation.** Use the same eligibility, fit, and route identity at review and start. Keep the transactional claim, placement, and final shelf checks. Resume existing jobs from their saved progress and replan remaining stock under the existing recovery rules.
3. **Worker screen.** Put all offers under **Suggested moves**, switch the title when the level changes, and count the returned cards in the tab badge. Retire the worker slot picker and its standalone recommendation path once the staged list is connected. Keep **Hide for today**, **Undo**, move history, and return links in **Make space**.
4. **Local verification.** Run the staged planner against sample stock and compare it with the recorded AE1 replay. Walk through the level changes on a phone-sized screen. After the local walkthrough, deploy the guarded backend and frontend with new starts paused, then enable worker starts for a supervised first move.

### Acceptance checks

| Walkthrough | Expected result |
| --- | --- |
| There are five or more compatible nearby moves, plus wider and split options. | Show four nearby cards and a badge of four. As the worker completes or hides one, refill from the same level while a nearby route remains. Advance to wider and then split moves as each earlier level is exhausted. |
| A simple move becomes available again after the app has shown wider moves. | A new shortlist shows the simple move first. A move already started stays on its saved step. |
| D5 and D10 can both use D6, while D5 can also use D13. | Level 2 offers D10 → D6 first. The next check can offer D5 → D13. Both moves free a slot. |
| A source is hidden for today or has a matching fit failure. | The hidden source stays out of all levels for that worker until Undo or the next Dubai day. The failed placement stays out while the same allocation and destination stock match the failure. |
| A worker reviews a route and a closer destination later becomes available. | The original route can still start if the reviewed stock, fit, and eligibility pass the server recheck. |
| A split of 3 + 1 failed the physical fit check and the same pair can safely take 2 + 2. | Level 3 can offer the alternative quantities after reconciling stock at its recorded locations. |
| A reviewed destination is emptied or reserved by another operation before Start. | Offer a fresh review with updated eligible stock. Acquire the affected holds and write a job only when the route passes the server recheck. |
| A4-AE1 starts with 8 rolls. Move 5 to occupied A5-AE1 and 3 to occupied A7-AE1. | All 8 rolls are accounted for. A4-AE1 becomes available and adds one empty slot after the final physical check. |
| After the 5-roll placement, pause with 3 rolls still in A4-AE1. While paused, an order empties A7-AE1. | The order gets the destination stock after the safe pause releases the claim. Resuming leaves A7-AE1 empty and offers another eligible destination or closes with the actual result. |
| The worker places 3 rolls and the phone disconnects during the save. An order also asks for those rolls. | The order can use unclaimed stock. Show the 5 confirmed rolls in A5-AE1 and the 3 reported rolls in A7-AE1 separately. Recover the original save result or retry the same confirmation after checking the shelf. The move records one placement. If the outcome stays uncertain, the admin verifies the location before releasing the hold. |
| The worker reports a wrong destination after closing the move and an order has since picked stock from the reported slot. | Movements shows an unresolved issue. The admin verifies the current stock and affected order activity before a linked correction. The original receipt stays in the audit history. |
| A source has positive stock with invalid CBM, or an admin tries to change an active destination's label or capacity. | The worker sees why the plan is unavailable or the admin sees which move is holding the location. The inventory counts and active route are preserved. |
| A recommendation refresh fails, or all three levels complete successfully with zero eligible routes. | A failed refresh offers Retry. A successful empty result says **No suggested moves right now**. The badge never counts a missing list. |

Keep the existing regression cases for simultaneous claims, receiving and return-capacity conflicts, late actions, and occupancy rebuilds. Verify that successful moves preserve each SKU total and that admins can trace every placement to its job.

### Current code references

- [Worker My work](../src/pages/Packing/WorkerWorkPage.jsx) and [Admin Inventory Movements](../src/pages/Admin/AdminInventoryMovementsPage.jsx) are the entry points to extend.
- [Admin slot details](../src/pages/Admin/AdminSlotDetailsPage.jsx) provides the existing manual move and inventory controls.
- [Slot management and occupancy rebuild](../../megadie-backend/controllers/slotController.js) are additional inventory paths that need the shared guard.
- [Admin-only move route](../../megadie-backend/routes/slotItemRoutes.js), [stock movement controller](../../megadie-backend/controllers/slotItemController.js), [occupancy checks](../../megadie-backend/utils/slotOccupancy.js), [reservation locking](../../megadie-backend/utils/orderReservations.js), and [return inventory handling](../../megadie-backend/utils/stockReturnInventory.js) are the backend integration points.
