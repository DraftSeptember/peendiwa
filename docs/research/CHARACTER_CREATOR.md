# Character creator: principles for PEENDIWA (card CC1)

Principles only. No screen, art, name, item or wording is taken from any game, and nothing was downloaded from one. Sources (read as articles, for the idea, not copied): Game Developer on inclusive body design and on a creator whose clothes ignore body type; Axios and Blizzard Watch on games dropping gender locks; a UX Design piece on virtual identity systems. Evidence is thin on mobile and on option counts: those two parts below are our own judgment ([dk] = domain knowledge, check it with players).

## 1. Order of the steps
- One clear order, near to far: **Body** (shape, skin) -> **Head** (hair, face) -> **Clothes** (top, trousers, hat, colours) -> **Name**. People judge a figure by silhouette first, then face, then clothes; the name is last because it is a decision about "me", not about looks. [dk]
- Every step shows the whole figure turning, never a list of text. Changing an option moves the figure at once (no "apply" button).
- A **Random** button on every step set and once for the whole figure (one tap = a full, good-looking figure: all random picks come from the same curated lists, so a random result is never ugly or broken).
- The first start is a short path: a figure is already chosen when the screen opens, "Done" is always on screen. Nobody has to touch a step to start playing. Everything is editable later from the shirt button.

## 2. How many options (small, curated, all good)
- Few, each clearly different at the distance of the game's camera (2.7 m behind, a third-person view; the face is mostly seen from behind and the side).
- Body shapes 3 . Skin tones 8 (a wide range from very light to very dark, picked so the toon shading keeps its shape on all of them). Hair styles 7 (including bald and very short), hair colours 8. Eyes 4, brows 4. Tops 4, trousers 3, hats 4 (including none). Cloth colours 10 free + the colours earned from climbing.
- Hair colour and cloth colour are a palette of swatches, not a free colour wheel: a palette keeps the toon look and is quick on a thumb. [dk]
- Counts are a data file: more can be added without touching the screen.

## 3. Body type without forcing a gender
- No "Male / Female" question. The step is called **Body** with three shapes labelled **Body 1 / 2 / 3** (Thai: แบบรูปร่าง 1/2/3), each with a small picture. Only the shape differs (shoulders, chest, waist and hips, build); the names say nothing about gender, and the player decides what the figure means. A label never decides what the player can wear.
- **Nothing is locked to a body type**: every top, trousers, hat, hairstyle, face and colour fits all three bodies. This is a rule for the rig, not only for the menu: each garment is drawn as a function of the body's measurements, so no piece floats or cuts through the skin (checked by pictures, CC1 criterion 2).
- A body type never changes how the figure climbs or plays (same bones, same reach, same grip rules). Only drawn thickness changes.
- Our three shapes are not "male, female, other". Shape 1 is broader in the shoulders, 2 is narrower with fuller hips, 3 is in between and softer. Players may pick any.
- Known critique to watch: a neutral label can still imply "1 = male, 2 = female" by order. So the first screen picks one at random for a new player, and the pictures are shown in a neutral grey, not in their own skin colour or clothes.

## 4. Mobile use (390x844 first, then wide screens)
- Targets of at least 44 px, one thumb: step tabs at the bottom edge of the panel, options in a wrapping grid of chips and swatches, not small sliders. [dk]
- The figure keeps the top half of the screen, the options the bottom ~40%; on a wide screen the panel sits at the side. The figure stays visible while the player scrolls options.
- Turn by dragging on the figure (one finger), an automatic slow turn when idle. The 360-degree turn is also a pair of arrow buttons for those who cannot drag.
- No typing needed to start: a name has a default; the keyboard opens only when the player taps the name field. While it is open, key presses do not reach the game (the friend panel already works this way).
- Works without sound, without hover, and reads in both Thai and English.

## 5. Play with friends
- The name and the look are the only things shared; they cross the line as small numbers and a name, and the other side checks every field to a range before use (an unknown value becomes a default, never an error). Nothing from the other machine is trusted or kept as it came.
- Names are written with textContent only and are 16 characters at most (already the rule in `net/protocol.js`).
- No money, no chat, no shared item list: clothes you earned stay yours, but what a friend sees is only what you wear.

## 6. What we keep from the shop
- Items earned by climbing keep working. In the creator, an earned colour is one more swatch in that piece's palette (marked with a small star), and choosing one equips the same item as the shop does. Free swatches are plain colours. Clothing **styles** (tank, hoodie, shorts...) are free for everyone: styles are looks, not rewards; the shop stays about colours and gear that changes climbing.
