# Changelog

All notable design and gameplay changes, newest first. (Versions track the design iterations recorded in the GDD.)

## v1.6 — Survive reloads & disconnects
- **Local games resume on reload:** hot-seat and vs-Computer games are kept in `localStorage` and come back exactly where they stopped — mid-turn (no free re-roll), on the pass-the-device screen, or partway through the Computer's turn.
- **Online games rejoin automatically:** each player holds a seat token in `localStorage`; the server keeps the latest full game state and replay frames, so a reload, a network drop or a reopened browser reclaims the seat.
- **30-second disconnect countdown:** the connected player sees a banner counting down and can still finish their own turn. At 0 the game ends with no winner.
- **Guest takeover:** if the host drops, the server hands the full state to the guest, who runs the game until the host is back (the host's secret contract is then visible in the guest's browser data).
- **↺ New game** button (with confirm) leaves the current game; online it ends the game for both players. The waiting and reconnecting screens gain a **Cancel** button.
- Same seat opened in a second tab: the newest tab wins, the older one shows a notice.

## v1.5 — Clear "can I seize this?" notices
- The just-seized lock stays (a tile that just changed hands can't be seized back on the very next turn), but it is no longer silent. Previously the only hint was a greyed-out button reading "just changed hands — can't seize yet".
- **The rule is now stated up front, because it changes strategy:** it appears on the start screen (before *Start Game*, in every mode), as a dedicated **🔒 The seize lock** entry in the Rules panel (who is blocked, for how long, and what that means for planning), and as a line in the first-turn hint toast. Previously it was a single ambiguous sentence in Rules and absent from the start screen.
- While standing on an opponent tile, the controls panel now shows a high-contrast banner in one of three states: **✅ can seize** (cost vs. your coins), **💰 can't afford** (how many coins short), or **🔒 locked** (why, and the exact turn it unlocks — or that the game ends first).
- The same message pops up as a toast the moment you land on the tile, is repeated in the centred "No useful moves left — end your turn" overlay (which is what you're looking at when you're out of steps and can't seize), and the tile itself is labelled **🔒 Locked** / **Need $N** on the board. Opponent tiles you could step onto are labelled with the same state (`−1 · seize $N`, `−1 · $N to seize`, `−1 · 🔒 locked`).
- **Warned before you commit:** if the *last step* of your roll (the point after which nothing can be changed) would land you on an opponent tile you won't be able to seize — locked, or too expensive after the −1 toll — a confirmation appears first with the reason: **Step anyway** / **Choose another**. Earlier steps of a roll aren't interrupted, and nothing is shown when you *can* seize. The Computer bypasses the prompt.
- At the start of your turn, a toast tells you if a tile was just seized from you and when you'll be able to seize it back. The game log notes the lock when a tile is seized.
- Toasts are shown only to the human whose turn it is (never for the Computer, never to the waiting side of an online game).

## v1.4 — Removed AI Strategist & LLM opponent
- Removed the **🧠 AI Strategist** hint/taunt panel, the LLM-controlled (OpenAI) opponent, and the **Random bot** mode. Player 2 is now exactly **Human (hot-seat)**, **Computer**, or **Online opponent**.
- The rule-based bot (internally still `heuristicChoose`) is the only bot and is now labelled **Computer** everywhere a player sees it, instead of the jargony "Heuristic AI".
- `server.js` no longer requires `openai` or any API key — it only serves the game and relays online multiplayer. `ai_server.py` (the Python Flask AI Strategist backend) and its `requirements.txt` were deleted.
- No functional change to online play or to how the Computer opponent picks moves in this version (see the next entry for the heuristic scoring rework).

## v1.3 — Learnability & UX pass
- **Configurable turn count:** a *Number of turns* input on the start screen (default 20). In online games the **host's** value is authoritative. All docs and in-game text now reference this instead of a hardcoded 20.
- **Steal count fix:** the side-panel readout now shows **total states owned** rather than a "claimed" figure that special-cased the home tile — so seizing a home tile no longer leaves the count looking frozen.
- **Always-visible Flop:** Flop tiles carry a persistent thin **green outline** in every phase; the bright/thick green still marks the one you can claim *right now* (two-tier cue).
- **Movement guidance:** clicking a non-adjacent state (whether in the Flop/contract or not) now flashes "move one step at a time" instead of doing nothing.
- **Forced end of turn:** when ending is the only legal action, the board is covered with a single **End turn** button so play can't stall.
- **Low-coin flash** when the active player drops under $5; **end-of-turn summary** line (spent / states / cluster).
- **Secret Contract** is now always shown to its owner in **online & vs-AI** (with a panel glow when you're standing on it); hot-seat keeps the manual Reveal step.
- **Visual:** thicker blue step outlines; lighter $2 tier colour (clearer vs $3). The in-app **History** panel was removed (the JSON save still carries results); the rulebook is shorter and the Rules button is highlighted.

## v1.2 — Game replays
- When a game ends you can **⬇ Download this game** as a `circuit-replay-*.json` (turn-by-turn snapshots), and later **Load** it to watch it back with Prev / Play / Next controls (board read-only). Works for local and online games (online host records and shares it with the guest). Built into `index.html`.
- Verified: replays record/step/export correctly (132 assertions; ~41 frames per 20-turn game).

## v1.1 — Online multiplayer
- **Online multiplayer (in `index.html`):** two humans play over the internet via a **4-character room code** (Create / Join). Host-authoritative relay over **Socket.IO** on the Node server; deployable free on **Render.com** (includes `render.yaml`).
- The local game (`index.html`) and all AI modes are unchanged.
- Verified: relay protocol (create / join / full-room / state+action relay / disconnect cleanup) passes 12/12 checks; the game still passes the full local-play harness (4,000 games).

## v1.0 — AI opponent (Player 2)
- Player 2 can be **Human**, **Random bot** (uniform legal move), **Heuristic AI** (rule-based strategy), or **OpenAI AI** (model `gpt-5.4-nano` via function-calling — each legal move is a tool).
- AI turns are **animated**. Player 1 stays human.
- OpenAI bot runs through a small local Node server (`server.js`) that reads the key from a git-ignored **`.env`** — the key never touches the browser or the repo. Falls back to the heuristic if the server is unavailable.
- Verified: 5,000 AI-driven games, ~7.3M invariant/legality assertions, no failures; heuristic beats random ~99%.

## v0.9.7 — Out-of-reach pricing cue
- Flop states **within movement range but unaffordable** are now highlighted **yellow** (with their price) instead of being unmarked — so you can see targets you could reach if you had the money. No claim option appears; you can still walk over/toward them.

## v0.9.6 — JSON save files + visual polish
- **Storage switched from localStorage to JSON files** (per teacher feedback): 💾 **Save** downloads `circuit-save.json` (in-progress game + history); 📂 **Load** reads it back (also offered on the start screen). History is in-memory per session and included in the save file.
- Price-tier colours are now a **monochrome lavender ramp** ($2 lightest → $8 darkest).
- **Larger price numbers** on the board for legibility.
- Flop claim label now reads **"Claim for $X"**.

## v0.9.5 — Save & history
- **Autosave / resume:** the game in progress is snapshotted to the browser at the start of each turn; reload the page and a "Resume game" option appears on the start screen.
- **Game history:** finished games are recorded (winner, tiebreaker, each player's cluster / states / coins spent) and viewable via a 📜 **History** button; kept on this device, last 50 games, with a Clear option.
- Storage is browser-local (per device and per URL) and fails gracefully if unavailable (private mode, etc.).

## v0.9.4 — Claim is now a choice
- Clicking an affordable Flop tile opens a popup: **Claim** (ends turn), **Pass through** (move on without buying), or **Cancel**. Stepping onto a tile never auto-claims, so misclicks can't cost you a purchase, and you're never forced to claim a tile you only pass over.

## v0.9.3 — Pass-through fix
- An unclaimed Flop tile you **can't afford** is now walkable (pass through or stop on it); only affordable Flop tiles act as claim targets. Previously an unaffordable Flop tile blocked movement entirely.

## v0.9.2 — Coin cap & contract purchase flow
- **Coins capped at 20** to stop hoarding (Holding never exceeds the cap).
- Contract tiles are now **walkable**; you claim one only by standing on it and pressing **Reveal → Show → Buy** — passing over it is silent, and only the purchase reveals it.
- Buying draws a replacement immediately (reserved out of the pool); a player with no contract is regranted one at turn start if a state frees up.

## v0.9.1 — Game length
- Game length increased from 10 to **20 turns** (more room for the steal/contract layers and a late-game expansion-to-conflict arc). Re-verified with 3,000 simulated 20-turn games.

## v0.9 — Secret Contracts
- Each player holds one **private target state**, visible only to them via a two-step reveal that auto-hides on turn change.
- Pulled out of the shared pool: never appears in the Flop, can't be claimed/stolen by the opponent, can't be the opponent's contract.
- Same price/value as a Flop tile; claim it by moving onto it (not marked on the board — remember by name), then draw a new one. Cannot be discarded.
- Verified with 3,000 simulated games (~1,008,000 invariant checks passed).

## v0.8.1 — Smaller Flop
- Flop reduced from 6 to 3 states for sharper contention and faster turnover.

## v0.8 — Slower movement (d3)
- Movement die changed from d6 to **d3** so a single roll can't cross the board; positioning matters.
- Hold and movement fully separated: Roll to advance, or Hold for +5 coins.
- Lucky-6 discount retired.

## v0.7 — Stealing
- Seize an opponent's tile by paying **2x** its price; ends your turn.
- Anti-ping-pong lock: a tile that just changed hands can't be stolen back the very next turn.

## v0.6.x — Affordability, colour, scoring
- Blocking: you can never make a move you can't fully pay for (no negative currency).
- Cost-aware green highlights only show targets you can actually afford to reach.
- Price tiers recoloured to a violet→magenta gradient (no clash with gameplay colours).
- Scoring is your **largest connected cluster** (need not include the start). Tiebreakers: total states owned, then total coins spent, else a draw.

## v0.5.x — Movement-cost drain & UI
- Replaced start-of-turn drain with a move