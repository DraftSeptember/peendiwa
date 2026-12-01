# G2b: fixes before MVP reaches main (level 1; blocks MVP 3 + 4, L2 and L3)
Base: branch `mvp` (G1 + G2 + G3 combined). Lead's own run at 1180x820: climbing works by pointer events; not accepted yet. Read the G2.md and G3.md Logs first.

1. L3: camp draws 130,037 triangles, 64 calls (limit 120,000 and 80). Bring camp <= 112,000, climbing <= 105,000, every marker and both NPCs <= 115,000, at least 20 camera yaws each. Cheapest wins first (shadow casters, tree/rock segments, rig segments). Look must not visibly degrade.
2. L2: 20 of 20 releases inside radius and reach must grip, 0 of 20 outside. Find the cause of the 1 miss (do not just rerun), log it, run 60 + 60 over all three problems.
3. Elbow/any joint step <= 0.15 m per frame on all three problems, whole route (mid was 0.177).
4. Holds: most read as hollow outline rings because they are sunk in the rock. Make each a solid, filled, protruding form with a distinct silhouette per type (jug: thick lip; crimp: thin flat edge; sloper: broad dome; pinch: vertical fin; pocket: dark hole with rim; tufa: vertical rib). From the climb camera all holds must be recognisable as solid; hands must land on them. Contact must not float or sink > 3 cm.
5. Hero in climb: shoulder puffs separate from the torso, the hat hides the hands, the head shows a pointed chin. Torso-shoulder-arm must be continuous, head looks toward the moving hand or up, no cone chin.
6. Stamina at human pace (lead's decision, replaces the DESIGN.md drains): start from oneHand 1.3; drain jug 1, tufa 2, pocket 2.6, pinch 2.9, sloper 3.2, crimp 3.9; angle factor 1 + overhang/60. Tune from there. Add driver options wait / pxPerFrame / settle (wait = both hands on before each move). Presets: default 0/14/8, fast 24/14/4, practised 36/8/8, average 60/5/12, new 90/3/18. Required: all 3 routes finish at default, fast, practised and average (3 fresh reloads each); "new" finishes easy and mid. Stamina left at average: easy > mid > hard, hard 5 to 40. Update the numbers in docs/DESIGN.md.
6b. Slow release on mid, hold 9/8 to 10, right hand: at 8 and 5 px/frame the first release was reported 0.39 m off the hold (reported by the UI chat, not reproduced by the lead). Find the cause; it may be the same as item 2. First release must grip at 14, 8, 5 and 3 px/frame.
6c. Cheap, optional: recordAttempt only once both hands have left the start holds' first grip (first real move), not on entering the climb.
7. Journal topo uses the same hold colours as the wall (journal.js has its own table; share one).
8. Still true: all G2 and G3 criteria, driver completes all three, Daeng's quest reacts to a real climbed tick and it survives reload, portrait 390x844 climb view shows the next reach zone, no console errors, JS <= 250 KB gzip.

## Log
