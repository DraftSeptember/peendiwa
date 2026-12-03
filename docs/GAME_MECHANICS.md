# GAME MECHANICS (GDD): PROJECT CLIMB

> ที่มา: เจ้าของส่งมาในแชต 2026-12-03 เป็นเอกสารกลไกเกม (game mechanics) · บันทึกตามต้นฉบับ
> ยังไม่ใช่คำตัดสินเรื่องลำดับงาน: ข้อไหนจะเข้า MVP ให้ดู `docs/MVP.md` และ `docs/OWNER_DECISIONS.md`
> ตารางสรุป: ชีต [PEENDIWA – Game Mechanics Summary](https://claude.ai/artifact/RkX2f6Txr7uCAzzb1wkASv) (3 แผ่น: Mechanics · Hold Types · Grades)

**Genre:** Realistic Bouldering & Rock Climbing Simulation
**Core Pillars:** Route Reading • Tactile Discovery • Body Tension & Physics

---

## 1. High Concept & Vision
Shift rock climbing gameplay away from pressing buttons on glowing ledges toward an authentic outdoor bouldering simulation. Players **do not know hold types in advance**. Instead, they must rely on reading environmental cues on the rock face, trial-and-error (Projecting), and building Muscle Memory to send increasingly complex routes.

---

## 2. Route Reading & Muscle Memory
* **Pre-Climb Inspection (Visual Cues):** No UI labels or glowing highlights. Players analyze the rock face using natural indicators:
  * **Chalk Marks:** Indicate frequently grabbed holds (including "red herring" holds that lead to dead ends).
  * **Rubber Scuffs & Polished Rock:** Dark rubber streaks hint at footholds, while glossy, over-used rock signals low friction.
  * **Geometry & Lighting:** Players orbit the camera to inspect crack depth, edge sharpness, and wall inclination.
  * **Topo Sketch:** A hand-drawn guidebook sketch providing only the general direction of the climb—no exact hand or foot placements.
* **Tactile Discovery & Hold Mastery Tiers:**
  * **Unknown (1st Attempt):** Character palpates the rock to find the edge, over-gripping out of tension, draining high stamina with high slip risk.
  * **Familiar (2nd–3rd Attempt):** Character understands the hold's geometry, optimizing wrist angle and reducing stamina drain.
  * **Dialed-in (Mastered):** Subtle diegetic markers appear in the character's perception; the system automatically snaps the hand to the optimal grip angle.
* **Projecting & Tick Marks:** Falling is not a Game Over—it is data gathering. Players can command the character to draw chalk **Tick Marks** on blind footholds or hidden edges to improve precision on subsequent attempts.

---

## 3. Controls & Multi-Sensory Feedback
* **Two-Stage Grip Control:**
  1. **Aim & Reach (Light Press / Half-Trigger):** Reach out to palpate and feel the hold without committing full body weight.
  2. **Commit & Grip (Full Press / Commit Input):** Load body weight onto the hold and grip according to its true surface geometry.
  3. **Micro-Adjustment:** Use Scroll Wheel / Directional inputs to adjust wrist angle and body tension on unfamiliar holds.
* **Diegetic & Multi-Sensory Feedback:**
  * **Visual:** Dynamic hand poses adapt to the rock (deep wrap on Jugs vs. trembling fingertips on Crimps); chalk dust and sand particles shed when a grip begins to slip.
  * **Audio:** Distinct surface friction sounds (gritty sandstone vs. squeaky polished rock) and dynamic breathing reflecting physical strain.
  * **Haptics:** Solid single thud on secure Jugs; escalating high-frequency buzz on Slopers or Micro-Crimps as grip nears failure.
  * **Subtle UI:** A minimal Grip Stability Ring appears around the hand only on Unknown holds, shrinking and shifting color based on slip risk.

---

## 4. Stamina & Forearm Pump System
A dual-layer stamina architecture forces players to manage energy, find rests, and avoid over-gripping:
* **Core Stamina (Overall Energy):** Governs explosive pulls, dynamic moves (Dynos), and core tension. Recovers slowly.
* **Forearm Pump Gauge (Lactic Acid Buildup):** Rises rapidly while gripping or crimping. At 100%, fingers involuntarily open (grip failure), even if Core Stamina remains.

| Hold Type | Pump Buildup Rate | Mechanics & Vulnerabilities |
| :--- | :--- | :--- |
| **Jug (Deep Bucket)** | Very Low / Negative | Primary rest point. Trigger **Shake Out** and **Chalk Up** actions to actively drain the Pump Gauge. |
| **Crimp (Small Edge)** | Very High | High finger strain. Holding longer than 4–5 seconds without movement causes finger tremors and sudden pop-off. |
| **Sloper (Rounded Slope)** | Moderate – High | Relies on friction and Center of Gravity (COG). High hips or bad pull angles cause immediate slip regardless of stamina. |
| **Pinch (Opposing Sides)** | High | Rapid thumb/palm fatigue, but provides high lateral stability for side-pulls. |
| **Undercling (Inverted)** | Moderate | Requires opposing foot pressure. If feet slip, hands immediately peel off. |

---

## 5. Footwork & Center of Gravity (COG)
* **Foot Placement Controls:** Holding a modifier shifts control to the left/right foot. The character looks down (temporarily limiting upward visibility). Without prior inspection or Tick Marks, initial blind foot placements have higher error margins and require micro-adjustments.
* **Foot Techniques:**
  * **Edging:** Standing on small ledges with the inner shoe edge for high stability.
  * **Smearing:** Pressing the sole flat against blank rock using rubber friction (slips easily if pressure angle is off-perpendicular).
  * **Heel Hook / Toe Hook:** Hooking waist- or chest-level holds to pull with the legs, drastically reducing Forearm Pump.
* **Center of Gravity (COG) & Weight Distribution:** Players freely shift hips and torso. Keeping **Hips-In** or **Flagging** a leg transfers body weight onto the feet, reducing arm load and Forearm Pump buildup by **40–60%**. If feet slip (**Cut Loose**), full body weight shocks the hands, spiking Forearm Pump by **25–40%**.

---

## 6. Character Progression & Training
* **Four Core Attributes:**
  1. **Finger Strength:** Slows Pump buildup on Crimps/Pinches and extends hold time on Unknown holds.
  2. **Endurance & Recovery:** Expands Core Stamina capacity and accelerates Pump recovery during Shake Outs.
  3. **Flexibility & Hip Mobility:** Increases High Step reach, Heel/Toe Hook angles, and Hips-In efficiency.
  4. **Route Reading & Muscle Memory:** Reduces the number of attempts required to turn Unknown holds into **Dialed-in** holds.
* **Growth Loops:**
  * **On-the-Wall Adaptation:** Gain hold-type affinity by climbing specific styles and earn Route Reading XP from falls.
  * **Off-the-Wall Training (Base Camp):** Play targeted mini-games on the **Hangboard**, **Campus Board**, **Mobility Mat**, and **4x4 Endurance Drills** (limited daily sessions).
* **Recovery & Perks:** Overtraining causes **Tendon Fatigue** (temporary strength debuff or multi-day Pulley Strain injury) and **Skin Wear** (thin, sensitive fingertips). Resting builds **Calluses** for permanent friction bonuses. Reaching attribute thresholds unlocks technique perks such as *Silent Feet*, *Drop Knee*, and *Micro-Shake*.

---

## 7. Level Structure & Bouldering Grade System (V0 – V10+)
* **V-Scale Progression:**
  * **V0 – V2 (Beginner / Slab):** Vertical or less-than-vertical walls, large Jugs, thick chalk lines. Focuses on basic weight transfer.
  * **V3 – V5 (Intermediate / Vertical):** 90-degree walls introducing medium Crimps, Slopers, and decoy chalk marks. Requires Flagging and Heel Hooks.
  * **V6 – V8 (Advanced / Overhang):** 30–45 degree overhangs featuring Pinches, Micro-Crimps, and minimal chalk cues. Demands Tick Marks and Drop Knees.
  * **V9 – V10+ (Project / Roof):** Horizontal ceiling climbs and sequential Dynos on unclimbed, pristine rock. Requires extensive Projecting until holds are Dialed-in.
* **4-Phase Route Anatomy:** Every boulder problem is structured into **Sit Start** (initial COG lock) → **Setup Moves** (rhythm & chalk check) → **The Crux** (peak physical/technical bottleneck) → **Top-Out / Finish Hold** (2-second control hold while fully pumped).
* **Multiple Beta Solutions:** Routes are designed to be solved via distinct playstyles—**Power Beta** (high finger/pull strength), **Technical Beta** (flexibility, Heel Hooks, Drop Knees), or **Analytical Beta** (Dialed-in optimization and Tick Marks).
