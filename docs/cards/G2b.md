# G2b: fixes before MVP reaches main (level 1; blocks MVP 3 + 4, L2 and L3)
Base: branch `mvp` (G1 + G2 + G3 combined). Lead's own run at 1180x820: climbing works by pointer events; not accepted yet. Read the G2.md and G3.md Logs first.

1. L3: camp draws 130,037 triangles, 64 calls (limit 120,000 and 80). Bring camp <= 112,000, climbing <= 105,000, every marker and both NPCs <= 115,000, at least 20 camera yaws each. Cheapest wins first (shadow casters, tree/rock segments, rig segments). Look must not visibly degrade.
2. L2: 20 of 20 releases inside radius and reach must grip, 0 of 20 outside. Find the cause of the 1 miss (do not just rerun), log it, run 60 + 60 over all three problems.
3. Elbow/any joint step <= 0.15 m per frame on all three problems, whole route (mid was 0.177).
4. Holds: most read as hollow outline rings because they are sunk in the rock. Make each a solid, filled, protruding form with a distinct silhouette per type (jug: thick lip; crimp: thin flat edge; sloper: broad dome; pinch: vertical fin; pocket: dark hole with rim; tufa: vertical rib). From the climb camera all holds must be recognisable as solid; hands must land on them. Contact must not float or sink > 3 cm.
5. Hero in climb: shoulder puffs separate from the torso, the hat hides the hands, the head shows a pointed chin. Torso-shoulder-arm must be continuous, head looks toward the moving hand or up, no cone chin.
6. Difficulty order by driver stamina left: easy > mid > hard, with hard 5 to 25 and mid 20 to 45.
7. Journal topo uses the same hold colours as the wall (journal.js has its own table; share one).
8. Still true: all G2 and G3 criteria, driver completes all three, Daeng's quest reacts to a real climbed tick and it survives reload, portrait 390x844 climb view shows the next reach zone, no console errors, JS <= 250 KB gzip.

## Log
