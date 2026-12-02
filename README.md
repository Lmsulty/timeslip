# Timeslip

**A browser voxel sandbox where planets orbit a black hole and time moves differently on each one.**

## ▶ Play

**https://lmsulty.github.io/timeslip/**

Best in **Chrome on a laptop or desktop**, with a keyboard and mouse. Nothing to install.

---

## The story

Far past the wormhole, your ship set down on a grassy planet circling a giant black hole. This planet is home now. Kevin, the ship's polite, British maintenance robot, came along too, and he has opinions about everything you build.

Three more planets orbit the black hole, each one closer to it than home. Near a black hole, time slows down: **an hour on the water world costs sixty hours back home.** Every trip brings back new blocks and discoveries, but you pay for them in time.

And home doesn't wait. Stay away long enough and nature creeps back into everything you've built, unless a Time anchor keeps watch.

> *Build a home. Explore the planets. Mind the clock.*

---

## Features

### 🧱 Core building
- Break and place blocks, with a 9-slot hotbar and a 36-slot inventory
- Rolling hills, tiered pagoda-style trees, and sand in the low ground
- **Caves:** winding tunnels, big caverns deep down, sinkholes and walk-in hillside entrances
- **Water** on the water world, with an underwater view when your head goes under
- **Day and night:** two suns, a full day in about 6 real minutes, stars and a galaxy band at night. Press T to speed it up
- **Survival and creative:** in survival, blocks you break go into your inventory. Press C for creative mode (unlimited blocks)
- **Everything saves automatically** in your browser: every planet's builds, your inventory and the clocks
- Graphics settings (Auto / Low / Medium / High). Auto steps down by itself if the game stutters
- Every texture is pixel art drawn in code. No image files

### 🔨 Crafting and planet recipes
Open the inventory (E or Tab) to craft. Recipes you can make right now move to the top.

| Make | From |
|---|---|
| Planks | wood |
| Stone bricks | stone |
| Glass | sand |
| Glow lamp | planks, stone bricks, and leaves *or* glow dust |
| Felt block | grazer fleece |
| **Pearl tile** | eel scale + sand *(water world)* |
| **Ember lamp** | cinder shard + black glass *(lava planet)* |
| **Frost glass** | frost crystal + glass *(Hoarveil)* |
| **Time anchor** | one drop from each planet, plus glow dust from home: the rarest block in the game |

### 🐾 Creatures on each planet
Every planet has its own creature, and each one drops something you can only get there.

| Planet | Creature | Drops |
|---|---|---|
| Home | **Grazer**: a chunky six-legged herbivore that roams in herds and grazes | grazer fleece |
| Home (night) | **Glow critter**: small, shy and glowing. Comes out at night, runs if you get close, leaves at dawn | glow dust |
| Water world | **Reef eel**: a long teal eel that swims off if you get close | eel scale |
| Lava planet | **Cinder golem**: a slow lump of black glass. Ignores you, unless you hit it | cinder shard |
| Hoarveil | **Frost crawler**: a small many-legged crystal crawler that scuttles about in groups | frost crystal |

Glowing creatures cast a soft light around them in the dark.

### 🌍 An infinite world
Each planet is endless. The land is built in chunks around you as you walk, so the world keeps going. It's all grown from a seed, so only the blocks you change are saved. Home is drawn **curved**, so the land bends away like a small planet.

### 🚀 Four planets and rocket travel
Walk to the rocket's ramp and press **R** to open the star map. Pick a planet and launch. There's a takeoff and landing cutscene, and you and Kevin arrive together. Your inventory comes with you, and each planet keeps its own builds.

| Planet | What it's like | Time slip |
|---|---|---|
| **Home** | Golden meadows, tiered forests and deep caves | ×1 |
| **Hoarveil** | Snowfields, crevasses and glowing crystal under shelves of frozen cloud | ×4 |
| **Lava planet** | Black glass hills split by glowing cracks, under a dark red sky | ×10 |
| **Water world** | Shallow teal seas, pale sand islands and a ringed planet overhead | ×60 |

The black hole hangs in every sky, and looks bigger the closer you are to it.

### ⏳ The time slip
- **Two clocks:** away from home, a readout in the corner shows **SHIP** time (how long you've played on this trip) and **HOME** time racing ahead. One minute on the water world is an hour at home.
- **Kevin keeps count.** He warns you now and then on high-slip planets, and tells you how much home aged when you land back.
- **Home moves on without you.** You land back home at a different time of day.
- **Overgrowth:** after a long trip, nature creeps into your builds. Vines hang from your walls, moss grows on top of your blocks, bushes sprout and grass grows back. It only ever fills empty space, never inside your houses.
- **Weathering:** after a *very* long trip, a few of your outside blocks look their age (cracked planks, cracked stone bricks, cracked glass, weathered wood). Breaking one gives you the original block back.
- **Time anchors:** place one at home and it keeps watch. Nothing overgrows or weathers near it, and it gathers wood, stone, sand, leaves (and sometimes glow dust or grazer fleece) as home time passes. The longer you're away, the more it collects. Right-click it to collect.

### 🤖 Kevin
Your robot companion (more below).

### 👥 Multiplayer
Click **Join multiplayer** on the title screen, type a name, and you're in a shared home world with everyone else who's joined. You see other players as little space explorers with name tags, and every block anyone breaks or places shows up live for everyone. The shared world is saved online, so people who join later see what's been built. Multiplayer is creative mode, and your single-player saves are never touched.

---

## Meet Kevin, the AI companion

Kevin is the ship's maintenance robot: a blocky robot with a TV screen for a face. He's dry, a little smug, very British, and loyal.

**What he does:**
- **Follows you everywhere.** He walks, hurries to catch up, and teleports to you if he falls too far behind, so he never gets lost.
- **Chats.** Press **Enter** and type anything. He knows the time of day, what you're holding, which creatures are nearby and what's happened recently.
- **Builds.** Ask for a **wall, tower, hut, bridge** or **lamps**. He shows a see-through preview of the build, you point at a spot and hold steady to confirm, then he clears the ground and places it block by block. In survival he uses blocks from your inventory.
- **Digs.** Ask for a **tunnel** or a **staircase down**, and he lights it with glow lamps as he goes.
- **Takes orders.** "Stay here", "follow me", "stop". Up to three jobs in one message: *"build a hut, then light it up."*
- **Speaks out loud** with a British voice (press **M** to mute), with a speech bubble and captions when he's out of sight.
- **Reacts.** He has things to say when you hit him (he gets more annoyed each time), stare at the black hole, see a new creature, craft your first Time anchor, take off, land, or come home to an overgrown base. His pixel face changes too: idle, talking, thinking and annoyed.
- **Rename him** by looking at him and pressing **N**.

He never breaks a block you placed. He only clears natural ground.

**How it works:**
- When you chat, the game sends your message, a few facts about the game and the last few messages to a **Supabase Edge Function**. That function asks **Claude** (Anthropic's AI) for Kevin's reply, in character.
- If you asked him to *do* something, Claude tags the reply with an action from a fixed list (like `hut` or `stay`). The game double-checks the action, then works out all the details itself: where, how big and which blocks.
- The API key lives only on the server. It's never sent to the browser.
- **Offline fallback brain:** if the server can't be reached, is slow or isn't set up, Kevin switches to a built-in brain with hand-written lines and keyword commands. He always has something to say and can still build.

---

## Controls

| | |
|---|---|
| **Move** | **WASD** walk · **Mouse** look · **Space** jump · **Esc** pause |
| **Build** | **Left click** break · **Right click** place · **1–9** or **scroll** pick a block · **Right click** a Time anchor (at home) to collect |
| **Items** | **E** or **Tab** inventory & crafting · **C** creative mode |
| **Kevin** | **Enter** chat · **N** rename (look at him) · **M** mute |
| **Travel** | **R** board the rocket (at its ramp) · **T** speed up time |

Everything saves automatically.

---

## How it's built

- **Three.js** for the 3D graphics and **Vite** to build it
- **Plain JavaScript**, split into small files by purpose (`world.js`, `terrain.js`, `kevin.js`, `multiplayer.js`...)
- **All textures drawn in code** as canvas pixel art. Every colour lives in one file, `src/theme.js`
- **Supabase** for Kevin's online brain (an Edge Function that calls Claude) and for multiplayer (live channels and a database table for shared blocks)
- **GitHub Pages** hosting, deployed automatically by GitHub Actions on every push
- Built with **Claude Code**

### Run it yourself
```bash
npm install
npm run dev
```
The game runs without any setup. Kevin uses his offline brain and multiplayer can't connect. To switch those on, copy `.env.example` to `.env` and add your own Supabase project's URL and public anon key.

---

## What's next

**Multiplayer on the other planets.** Each planet is already its own room in the code: its own live channel and its own rows in the database. The next step is letting the rocket fly in multiplayer, so friends can explore the water world, lava planet and Hoarveil together.

---

## Team

**Liam Sultana** and **Mickey Simi**
