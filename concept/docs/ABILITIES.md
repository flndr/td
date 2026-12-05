# Tower abilities: brief for the idea swarm

## What the player asked for

"Launch a swarm to explore different perks for towers once they reach the next tech age. We could also do it like this: every 4th or 5th upgrade is an upgrade to the next tech age for a tower, and then we can pick a special ability. For example piercing, or double, triple shot, or extreme range, or lower range but extreme fire rate, stuff like that. For the bombs, clustering and so on. Come up with ideas for all towers. And of course we need a screen to select and explain the upgrades in the game UI."

Background you need: /tmp/claude-0/s/158573741181/scratchpad/AGES.md (the ages concept; read "The idea in one paragraph", the tower-family table and "How ages advance") and /tmp/claude-0/s/158573741181/scratchpad/BRIEF.md (the base game and what the player wants from it: a power fantasy, "become super strong and kill super many waves", explicitly not a puzzle).

## How abilities fit into the game

- Eight tower families. Each tower climbs through up to six forms (Stone, Bronze, Medieval, Industrial, Modern, Future). Four families start in the Stone Age (Shooter, Bombard, Snare, Treasury); Marksman and Rally start in the Bronze Age, Plague in the Medieval Age, Storm in the Industrial Age.
- In each age a tower takes five ordinary upgrades on its three tracks; the next upgrade is the age step, which morphs that tower into its next form and lets the player **pick one special ability** for that tower from a few offered. A tower that goes all the way collects up to five abilities (fewer for families that start later).
- Abilities belong to one tower, not to the whole run. They stay with the tower through later forms, so their names and rules must make sense for a sling thrower, a gatling gun and a pulse laser alike (or say how the name changes with the form).
- The run-wide perks picked on level-up already exist and stay. Read `PERKS` in /home/user/td/src/config.ts and do not duplicate them: an ability changes how ONE tower plays.

## What the simulation can already do (read /home/user/td/src/game.ts and /home/user/td/src/config.ts)

Know the real mechanics before proposing: per-tower damage, fire rate, range, crit chance and crit multiplier; Shooter extra targets; Bombard lobbed shells with a blast radius and a crowd falloff past 8 targets; Snare pulses with slow (capped at 85%) and a freeze with an immunity window; Storm chain jumps with falloff; Marksman piercing beam with a width; Plague pools with lingering poison, merged pools and a pool cap; Rally damage and fire-rate boosts to towers in range (strongest wins, no stacking); Treasury income on a timer and a kill-gold bounty; enemy armour (flat per hit, minimum 30% damage), regenerating shields, splitters, healers, bosses; a 450 live-enemy cap; targeting modes first / strong / last. Hundreds of enemies are on screen, so anything that multiplies projectiles or per-enemy work needs a cost in mind.

## What makes a good ability here

- **It changes how the tower behaves or where you want to put it**, not just a number. "+20% damage" is what the upgrade tracks are for.
- **Trade-offs are welcome** when both sides are exciting ("half the range, three times the fire rate"), never when one side is a trap.
- **Readable in one glance on a phone**: a name of one to three words and an explanation of at most about 90 characters that a first-time player understands without a glossary.
- **Visible on the board**: the player should see that this tower is special (a different shot, a different effect, a mark on the tower).
- **Power fantasy first.** Stacking abilities on one tower should produce something absurd and delightful by the Future form. Say how your abilities combine with each other on the same tower.
- **No hard counters and no puzzles.** Nothing that makes a tower useless against an enemy type, nothing that needs a specific layout to work at all.
- **Feasible.** Each idea must be implementable in the existing simulation and renderer without a rewrite, and must not blow the performance budget.

## What to deliver, per family

Write one file per family: /tmp/claude-0/s/158573741181/scratchpad/abilities/<family>.md (family = shooter, bombard, snare, treasury, marksman, rally, plague, storm).

1. **The long list**: at least 14 distinct ideas, deliberately spread over these kinds: behaviour changers (piercing, ricochet, cluster...), big trade-offs, range and placement changers, crowd tools, boss and big-target tools, status and synergy with other families (burning, frozen, poisoned, marked, shielded...), economy or utility, and at least two strange ones you are not sure about. For each: name; the player-facing line (max ~90 characters); the exact rule with starting numbers; the trade-off if any; whether it can be picked more than once and what each rank does; what the player sees and hears; how it would be built (which existing mechanic it extends, rough effort small / medium / large, any performance risk); what it combines well with.
2. **Your shortlist**: the 8 you would ship for this family, and why those.
3. **How they are offered**: your recommendation for this family on (a) the same fixed choices at each age step versus a random draw from the family's pool, (b) how many are offered at once, (c) which abilities should only appear from a certain age on, (d) what a tower with all its picks looks like at the Future form: describe two or three dream builds.
4. **Risks**: balance and performance worries, and anything that could confuse the player.

Do not edit any file under /home/user/td. No git. Your final message: a short summary of the shortlist for each family you covered and the path of each file.
