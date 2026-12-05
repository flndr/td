# Age of Defense: tower abilities (final design)

One design merged from the eight family proposals and the research. The same content as data is in `/tmp/claude-0/s/158573741181/scratchpad/abilities/abilities.json` (both were made from one source file, so they agree). Numbers are starting values to tune.

## 1. Structure and rules

**Three paths per family, each a ladder of tiers. At every pick the player advances one path by one tier.**

- The pick sheet for a family always shows the same three cards: the next tier of each path. Path A is always the top card, B the middle, C the bottom.
- Tiers add up: a tower with Volley III has Double Shot, Triple Shot and Ricochet.
- Any split is allowed: 5-0-0, 4-1-0, 3-2-0, 2-2-1 and so on (Storm: 3-0-0, 2-1-0, 1-1-1). There is no "only two paths" rule and no cap on showpieces per board.
- The top tier of each path is its **showpiece** (marked ★). It can only be reached by putting every pick into that path, so it always arrives at the last pick (the Future form). Mixed builds get the middle tiers instead, which are worth having on their own.
- Each path has an identity a player can name ("the fast one", "the far one"), a glyph, and a tint of the family's role colour. The role colour itself never changes.
- **Picks per tower**: every tower picks at each age step; families that start in a later age also pick once when they are built.

| Family | Code | Starts | Picks (when) | Path length | Tier size |
|---|---|---|---|---|---|
| Shooter | pulse | Stone | 5 (Bronze, Medieval, Industrial, Modern, Future) | 3 x 5 | normal |
| Bombard | nova | Stone | 5 (same) | 3 x 5 | normal |
| Snare | cryo | Stone | 5 (same) | 3 x 5 | normal |
| Treasury | mint | Stone | 5 (same) | 3 x 5 | normal |
| Marksman | lance | Bronze | 5 (at build, Medieval, Industrial, Modern, Future) | 3 x 5 | normal |
| Rally | beacon | Bronze | 5 (same) | 3 x 5 | normal |
| Plague | venom | Medieval | 4 (at build, Industrial, Modern, Future) | 3 x 4 | about 1.25x |
| Storm | tesla | Industrial | 3 (at build, Modern, Future) | 3 x 3 | about 1.67x |

That is 111 tiers: 80 small to build, 30 medium, 1 large (Rally Combined Arms).

**Rules every tier follows**

1. It changes behaviour or placement and shows on the board. Where a tier also raises a number, it adds something visible with it (Triple Shot sends spare shots into a lone target; Chain Cluster makes a second ring of pops).
2. Effects scale with the tower (multiples of its damage, rate, range) or with the wave (Treasury converters), never flat, so nothing falls off by wave 150.
3. Trade-offs are printed on the card in the tower's real numbers, and the gain is visibly larger than the loss (Hailstorm: range x0.6, rate x2.5).
4. Every middle tier pays off on its own. Synergies with other families are bonuses on top and always say what they work with ("Works with: Snare"). Nothing is offered or withheld depending on what the player owns.
5. Names are one to three words and read for every form of the family (Heavy Payload, not Heavy Shell; Twin Salvo, not Twin Barrel). Where the effect looks different per age, the art changes, not the name.
6. Card lines are at most 80 characters (checked by the generator).
7. Shared effects use the shared statuses in section 3, with their stacking rules and limits. No ability invents a private version of slow, freeze, armour break, "takes more damage", burn or push.

**Why the fixed ladder fits the material.** The designers' best ideas already came in families of three directions (more bullets / faster bullets / bullets that go through; more bangs / bigger bangs / farther bangs) and many had ranks (Split Shot x3, Cluster x3, Flash Freeze x3, Brittle x3). The ladder keeps those ranks as tiers, puts the player's own examples on the first tiers where they are met at the first pick (Double Shot, Hailstorm, Eagle Eye, Piercing; Cluster Bomb), and replaces the designers' age gates with tier order: a strong late idea simply sits high on its ladder. The few things that did not fit (abilities that removed a tower's attack, abilities only offered when another family was owned) were reshaped, see section 7.

## 2. The eight families

Each family: an overview of its three paths (★ = showpiece), then one table per path. "Build" names the build effort and the existing mechanic it extends. The JSON also carries, per tier, a `card_numbers` template for the before-and-after line on the pick card.

### Shooter (`pulse`): 5 picks

Forms: Sling Thrower -> Archer Tower -> Repeating Crossbow -> Gatling Gun -> Machine-Gun Nest -> Pulse Laser. Picks at: Bronze, Medieval, Industrial, Modern, Future.

Fast single target. Its abilities work on many small hits: more bullets, faster bullets, bullets that go through.

| | **A. Volley** (More bullets: every shot hits several enemies.) | **B. Hailstorm** (Close and furious: short range, extreme fire rate, shreds armour.) | **C. Longshot** (Far and piercing: covers a long stretch, shots go through.) |
|---|---|---|---|
| 1 | Double Shot | Hailstorm | Eagle Eye |
| 2 | Triple Shot | Wind-Up | Piercing |
| 3 | Ricochet | Shred | Pinning Fire |
| 4 | Shrapnel | Focus Fire | Deep Pierce |
| 5 | Barrage ★ | Firestorm ★ | Golden Shot ★ |

**A. Volley**: More bullets: every shot hits several enemies. Glyph: fan of three arrows.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Double Shot** | Every shot also hits a second enemy. | +1 target per shot (s.multi +1), full damage, own crit roll per target. Adds to the Twin-Link perk; MAX_MULTI 8 still holds. | none | Two tracers leave in a narrow fan; the form shows a second stone, arrow, barrel cluster or emitter lens. | small; s.multi in computeStats / firePulse |
| 2 | **Triple Shot** | Hits a third enemy. Spare shots hit the main target instead. | +1 more target (+2 in all). If fewer enemies are in range than shots, every spare shot hits the main target again (own crit roll), so a lone boss takes all of them. | none | Three-way fan; on a lone target the tracers converge on it. | small; firePulse target loop |
| 3 | **Ricochet** | Critical hits bounce to a nearby enemy and can crit again. | When a hit from this tower crits, the shot bounces to the nearest enemy not yet hit by this shot within 1.6 tiles, full damage, fresh crit roll. The chain goes on while it crits, up to 3 bounces per shot. Bounces count toward the 48 hits-per-shot cap. *Works with: Crit perks (Sharp Eyes, Lethality); Pinning Fire on the Longshot path.* | none | White-cyan zig-zag with a ping spark at each bounce; the crit sound rises in pitch per bounce. | medium; hurt() returns crit; nearest-unmarked loop from fireTesla |
| 4 | **Shrapnel** | Enemies it kills burst into 3 fragments that hit enemies nearby. | On a kill by this tower (bounces included) 3 fragments hit the 3 nearest enemies within 1.0 tile for 50% of the killing hit, no crit; fragment kills make no more fragments. Goes through the death queue. | none | A small cyan three-line starburst at the dead enemy; no extra sound. | medium; death queue (dq, QUEUE_CAP) |
| 5★ | **Barrage** | Every 8th shot fires at every enemy in range at once. | A counter (Echo and free Rally shots count). The 8th shot fires one shot at every enemy in range, up to 24, each with the tower's other abilities (bounces, fragments). | none | A ring of 8 pips round the base fills; the barrage is a radial burst of tracers and a muzzle-flash ring. | small; counter on tower + inRange() |

**B. Hailstorm**: Close and furious: short range, extreme fire rate, shreds armour. Glyph: hail streaks.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Hailstorm** | Range x0.6, fire rate x2.5. Put it right at a bend. | Range x0.6, fire rate x2.5, damage per shot unchanged. | Range x0.6 for 2.5x the shots; at a bend it still covers two lane runs. | The head spins with a blur; tracers merge into a stream; spent stones, arrows or casings pile up at the base. | small; computeStats multipliers |
| 2 | **Wind-Up** | The longer it keeps firing, the faster it fires: up to double. | While it has fired in the last 1.5 s, fire rate +20% per second of firing, up to +100%. 1.5 s without a target resets it. | Slow start in every wave. | An arc meter on the base fills; the sling whirls faster, gatling barrels glow, the laser goes from cyan to white; pitch rises. | small; one float per tower in towerStep |
| 3 | **Shred** | Each hit cracks armour a little more: up to half of it gone. | Each hit raises the target's Cracked by 5 points, up to 50%, lasting 3 s after its last hit (shared status: armour counts at x(1-cracked), shields stop recharging). Its own shield damage x2. *Works with: Every tower that hits armour after it, especially Marksman and Bombard.* | none | Grey flakes fly off hit enemies; big ones get a cracked outline. | small; Cracked status in hurt() |
| 4 | **Focus Fire** | Each hit in a row on the same enemy deals 4% more, up to triple. | Consecutive shots with the same main target: +4% damage per hit, up to +200% (50 hits). A new main target resets it. Extra targets get half the bonus. Best on Strong targeting. | Resets on every target switch. | The tracer to the locked enemy thickens and whitens; a small reticle sits on it. | small; two fields per tower (lockId, lockN) |
| 5★ | **Firestorm** | At full spin it fires at triple speed and sets enemies Burning. | Wind-Up now goes to +200%. While Wind-Up is full, every hit sets Burning: 40% of the hit per second for 2 s (shared Burning). | none | At full spin the stream turns white-hot; burning enemies carry a cool white flame (never orange: the swarm is warm). | medium; Burning status, Wind-Up cap |

**C. Longshot**: Far and piercing: covers a long stretch, shots go through. Glyph: long arrow through a ring.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Eagle Eye** | Range x1.8, fire rate x0.8. Covers a long stretch of lane. | Range x1.8, fire rate x0.8. | -20% fire rate for 3.2x the area. | The form grows taller (lookout rock, crow's nest, scope, sensor mast); dashed long range ring; long thin tracers. | small; computeStats multipliers |
| 2 | **Piercing** | Shots go through their target and hit the 2 enemies behind it. | After the main hit the shot carries on 1.5 tiles along its line and hits the next 2 enemies within 0.2 tiles of it at 75%, own crit roll each. | none | The tracer runs through the target to the last enemy pierced with a spark on each; hard tips on the ammunition. | medium; slim-rectangle scan of 3x3 buckets, shotMark |
| 3 | **Pinning Fire** | Hits slow enemies 20%; slowed enemies are crit 40% more often. | Each hit Slows 20% for 0.6 s (shared Slowed). Hits on Slowed or Frozen enemies get +40% crit chance (crit still caps at 100%). *Works with: Snare slows count; Ricochet on the Volley path.* | none | Hit enemies trail a short cyan streak; crits on slowed enemies spark frost-blue. | small; slowE per hit, crit roll in hurt() |
| 4 | **Deep Pierce** | Shots ignore armour and go through 4 enemies, 2.5 tiles deep. | Piercing becomes 4 enemies over 2.5 tiles at 90%. Every hit of this tower ignores armour. | none | The tracer becomes a hard white needle; no armour sparks on hits. | small; F_PIERCE flag, Piercing numbers |
| 5★ | **Golden Shot** | Every 12th shot is golden: 15x damage, always crits, hits all in line. | A counter (Echo and free shots count). The 12th shot deals x15 damage, always crits, and hits every enemy on the line from the tower to the end of its range (width 0.3, crowd falloff from 16). | none | A ring of 12 pips fills; the golden shot is a thick white-gold line with a flash and a crack. | medium; counter + the Marksman line test |

**Checks.** Volley wants crowds anywhere; Hailstorm wants a bend and armour; Longshot wants a tile far from the lane or a long straight. Hailstorm and Eagle Eye multiply if both are taken (range x1.08, rate x2): a legal way to buy back the range with a pick, shown on the card in real numbers. Good mixes: Volley 3 + Longshot 2 (three piercing shots), Longshot 3 + Volley 2 (crit-on-slowed plus three targets), Hailstorm 2 + Longshot 3.

**Dream builds.**

- **The Lawnmower** (Hailstorm 2 + Volley 3): At a bend: 2.5x rate climbing to 5x, three targets per shot, crits bouncing through the crowd.
- **The Lighthouse** (Longshot 5): Middle of the board: long thin lines that pierce five deep without armour, a golden crack every 12th shot.
- **The Can Opener** (Hailstorm 4 + Volley 1): A spun-up double stream that cracks armour to half and triples on the boss; the Marksman next to it hits bare metal.

### Bombard (`nova`): 5 picks

Forms: Rock Thrower -> Catapult -> Trebuchet -> Field Cannon -> Howitzer -> Nova Cannon. Picks at: Bronze, Medieval, Industrial, Modern, Future.

Area damage at the moment of impact. Nothing here leaves dangerous ground behind: that is the Plague's job.

| | **A. Cluster** (More bangs: shells burst, skip and erupt down the lane.) | **B. Heavy** (Fewer, bigger shells that shove the swarm back and crack armour.) | **C. Siege** (Far reach and fire: long range, burning shells, flares, strikes from the sky.) |
|---|---|---|---|
| 1 | Cluster Bomb | Heavy Payload | Artillery |
| 2 | Skip Shot | Shockwave | Incendiary |
| 3 | Aftershock | Sunder | Twin Salvo |
| 4 | Chain Cluster | Direct Hit | Flare |
| 5 | Carpet ★ | The Big One ★ | Skyfall ★ |

**A. Cluster**: More bangs: shells burst, skip and erupt down the lane. Glyph: burst of five dots.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Cluster Bomb** | Each shell bursts into 3 bomblets that land along the lane. | On impact 3 bomblets land 0.18 s later on the lane at +0.55, +1.1 and -0.55 tiles of lane distance from the impact (lane offset alternating +-0.15): 40% damage, 55% radius, may crit, each with its own crowd falloff. Bomblets never trigger Echo or more bomblets (except Chain Cluster). | none | The shell cracks into glowing pellets that skip down the lane and pop in a ripple (one sound per cluster). Form marks: net bag of stones, bundle of pots, canister rounds, split lens. | small; shells pool (bomblet flag), path.at |
| 2 | **Skip Shot** | Shells bounce once up the lane and blast again where they land. | After the first impact the shell hops 1.0 tile toward the entrance (0.22 s) and blasts again at 70%, full radius. Cluster Bomb bursts on the last landing only. | none | A skipping boulder, a ricocheting ball, a beam that steps up the road; two thuds. | small; shell re-arms itself in shellStep |
| 3 | **Aftershock** | The ground erupts again where the shell hit, 0.6 s later. | 0.6 s after the first impact a second blast at the same point: 60% damage, full radius. The stream has moved on, so it hits mostly new enemies. Not on bomblets. | none | The ground cracks and glows, then bursts; a rumble then a boom. | small; delayed shell entry (x0 = x1) |
| 4 | **Chain Cluster** | Bomblets burst again: each throws 2 small ones further on. | Every Cluster bomblet splits once more into 2 mini-bomblets (+-0.55 tiles along the lane): 25% damage, 40% radius, one level only. Sub-blasts per shell capped at 12. | none | A two-stage ripple of pops down the lane. | small; bomblet flag depth 2 |
| 5★ | **Carpet** | Every 4th shot is a carpet: 6 full blasts walking down the lane. | A counter (Echo counts). The 4th shell lands as 6 full-damage blasts 0.5 tiles apart from the impact toward the exit, 0.08 s apart. Each carpet blast clusters (3 bomblets, no second split). | none | A line of explosions running down the road; shake 0.2. | medium; shell sequence in shellStep |

**B. Heavy**: Fewer, bigger shells that shove the swarm back and crack armour. Glyph: big round shell.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Heavy Payload** | Fires 60% slower; each shot hits 3x harder in a 50% bigger blast. | Fire rate x0.4, damage x3, radius x1.5, and this tower's crowd falloff starts at 16 targets instead of 8. Single target x1.2, thick crowd about x1.9. | Fire rate x0.4. | An oversized boulder, bomb or beam pulse; deep boom; a crater decal that fades in 1 s; shake 0.25. | small; computeStats + per-tower softcap in splashScale |
| 2 | **Shockwave** | Blasts knock enemies back down the lane. | Every enemy hit is Shoved back 0.35 tiles x (1 - 0.5 x distance from centre / radius); large enemies 0.15, bosses 0.05. Shared Shoved budget. *Works with: Plague pools and Snare fields: enemies walk through them again.* | none | A white shock ring; dots visibly thrown back; a heavy thump. | small; e.d -= push, Shoved budget |
| 3 | **Sunder** | Blasts crack armour: everything hit loses 60% armour for 4 s. | Enemies hit are Cracked 60% for 4 s (armour x0.4, shields stop recharging). Shared Cracked: strongest wins. *Works with: Shooter and Marksman hits after it.* | none | White fracture overlay on enemies r >= 0.17, a brighter tint on small ones; a crunch. | small; Cracked status |
| 4 | **Direct Hit** | The enemy it aims at takes 3x damage, ignoring armour; shells home in. | The shell homes on its aimed enemy and lands on it even if it moved; that enemy takes x3 damage ignoring armour; the rest of the blast is normal. Best on Strong targeting. | none | A white pin sits on the aimed enemy during the flight; a heavier hit text. | small; aim kept on the shell, one extra hurt() |
| 5★ | **The Big One** | Every 5th shell is the Big One: 6x damage, double blast, huge shove. | A counter (Echo counts). The 5th shell deals x6 damage, radius x2, crowd falloff from 32, Shockwave push x2 (budget still applies), shake 0.5. | none | The shell is drawn huge with a long shadow; a flash ring rolls out; a very low boom. | small; counter + multipliers |

**C. Siege**: Far reach and fire: long range, burning shells, flares, strikes from the sky. Glyph: high arc.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Artillery** | Range x2, a slightly bigger blast; cannot hit right next to itself. | Range x2, radius x1.15, minimum range 1.2 tiles, flight 0.8 s (same lead prediction). | Nothing within 1.2 tiles can be targeted. | A much higher arc whose ground shadow grows before impact; a falling whistle; raised arm or barrel; the dead ring drawn when selected. | small; computeStats + min-range test in targets() |
| 2 | **Incendiary** | Blasts set enemies Burning; poisoned ones take their poison at once. | Enemies hit are Burning: 30% of the blast damage per second for 2 s (shared Burning). Poisoned enemies hit also take their remaining poison at once x1.5 (poison per second x seconds left); the poison stays on. *Works with: Plague (poison it detonates).* | none | Cool-white flames on burning enemies; a green-white flash on poisoned ones. | small; Burning status; reads e.poison in the blast loop |
| 3 | **Twin Salvo** | Fires two shells at two different enemies, each at 75%. | Each shot fires 2 shells at the 2 best targets at least 1.2 tiles apart (one target: both land on it), 75% damage each, every on-hit ability on both. | none | Two arms or barrels; two arcs per volley. | small; targets(t, 2) with distance filter |
| 4 | **Flare** | Every 3rd shell is a flare: enemies it lights are Exposed +25% for 4 s. | Every 3rd shell also lights everything within 1.5x its radius: Exposed +25% for 4 s (shared Exposed: strongest wins). *Works with: Every other tower hitting the lit enemies.* | none | A lingering white magnesium glow on lit enemies (tint only). | small; Exposed status |
| 5★ | **Skyfall** | Every 4th shell falls on the biggest crowd anywhere on the map: 4x. | A counter (Echo counts). The 4th shell goes straight up and lands 1.5 s later on the densest lane tile of the whole board (shared Skystrike rule), x4 damage, radius x2, falloff from 16. Range does not matter for it. | none | A target circle on the crowd, a rising whistle, a pillar flash. Per form: a boulder flung off the screen, trebuchet stone, mortar round, howitzer shell, orbital beam. | medium; density map from bucket counts, shell re-target |

**Checks.** Cluster wins on dense waves, Heavy on armour and bosses, Siege on placement and team play. Heavy Payload multiplies into everything (bomblets, Twin Salvo, Skyfall), so Heavy 1-2 is a strong splash in any mix; it is not a free win because it cuts the fire rate that Cluster and Siege counters run on. Good mixes: Cluster 3 + Heavy 2, Siege 3 + Cluster 2 (two clustered shells from far away), Heavy 2 + Siege 2 + Cluster 1.

**Dream builds.**

- **Carpet Bomber** (Cluster 3 + Heavy 2): Heavy shells whose bomblets inherit x3, skipping and erupting down a bend while the shock throws the front back.
- **Earthquake** (Heavy 5): A slow, enormous thump every few seconds; armour cracked, the boss pinned under direct hits, every 5th shell a mushroom flash.
- **Orbital** (Siege 5): A back-row gun covering half the board, setting the lane alight, lighting targets for everyone, and dropping a pillar of light on the thickest knot.

### Snare (`cryo`): 5 picks

Forms: Tar Pit -> Net Thrower -> Caltrop Scatterer -> Barbed-Wire Post -> Cryo Sprayer -> Stasis Emitter. Picks at: Bronze, Medieval, Industrial, Modern, Future.

Slows an area. Its abilities freeze, make enemies take more, or drag them back. 'Slowed' and 'Frozen' are game words in every age; the art changes per form (tar, net, caltrops, wire, ice, stasis).

| | **A. Frost** (Freeze and shatter: stops crowds dead, then breaks them.) | **B. Brittle** (Support: enemies take more damage, neighbours fire faster.) | **C. Tide** (Reach and shove: drags the swarm back and throws its field far away.) |
|---|---|---|---|
| 1 | Flash Freeze | Brittle | Undertow |
| 2 | Rapid Pulse | Wide Field | Long Throw |
| 3 | Shatter | Cool Heads | Gather |
| 4 | Thermal Shock | Anchor | Spreading Chill |
| 5 | Standstill ★ | Shared Chill ★ | Riptide ★ |

**A. Frost**: Freeze and shatter: stops crowds dead, then breaks them. Glyph: crystal.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Flash Freeze** | Every 6 s its pulse freezes everything it touches. | A 6 s timer; the next pulse after it is ready Freezes every enemy in range (shared Frozen: 1.5 s, then 1.5 s immunity, never bosses, off at the live cap). Bosses in that pulse take its full slow instead of half. | none | The role ring flashes white a beat before; a hard white ring and a crack; enemies snap to the frozen look (stuck in tar, netted, pinned, snagged, iced, held in a bubble). | small; freeze() gate (Deep Freeze path) |
| 2 | **Rapid Pulse** | Range x0.6, pulse rate x3: a small, frantic field. | Range x0.6, pulse rate x3, pulse damage x0.8 (about 2.4x the damage on a shorter stretch). | Range x0.6. | A stutter of small rings; the tower shivers; a fast tick (rate-limited). | small; computeStats multipliers |
| 3 | **Shatter** | Frozen enemies in its field take double damage and burst on death. | Enemies Frozen inside its field (by anything) take x2 from every source while frozen; one that dies frozen bursts for 10% of its max health to enemies within 0.9 tiles (death queue). Bosses are never frozen, so never shattered. *Works with: Deep Freeze perk; Marksman Catalyst.* | none | Frozen enemies glint; on death a shard star and a glassy crack (tar shards, torn net, popped bubble). | small; per-enemy shatter flag, death queue |
| 4 | **Thermal Shock** | Every 4th pulse is a heat flash: 5x damage to slowed and frozen foes. | Every 4th pulse does not slow or freeze; it deals x5 pulse damage to every Slowed or Frozen enemy in range and ends their freeze (their immunity starts). | That pulse does not slow. | A white-hot ring breaks the blue rhythm (white, not orange); a sizzle. | small; pulse counter in fireCryo |
| 5★ | **Standstill** | Every 12 s a huge pulse freezes everything within 2.5x its range. | A 12 s timer: one pulse with 2.5x range Freezes every non-boss enemy in it (shared Frozen rules, Shatter applies), and bosses in it take its full slow for 1.5 s (85% cap). | none | The area dims and one huge ring rolls out. Per form: tar flood, net cascade, caltrop rain, wire snap, nitrogen burst, stasis bubble. | small; timer + freeze() gate |

**B. Brittle**: Support: enemies take more damage, neighbours fire faster. Glyph: cracked shield.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Brittle** | Enemies it slows are Exposed: +20% damage from everything. | Its pulses set Exposed +20% for as long as its slow lasts (shared Exposed: strongest wins, cap 50%). *Works with: Every damage tower.* | none | A cracked white outline on exposed enemies; damage numbers on them are ice-blue. | small; Exposed status in hurt() |
| 2 | **Wide Field** | Range x1.7, pulse damage x0.5. Slows and marks a whole bend. | Range x1.7, pulse damage x0.5. | Pulse damage x0.5. | A huge ground ring; the pulse drifts flakes, ash or loose net. | small; computeStats multipliers |
| 3 | **Cool Heads** | Towers next to it fire 20% faster. Adds on top of Rally boosts. | Every non-Snare tower whose centre is within 1.5 tiles gets fire rate x1.2. Several Cool Heads: strongest wins; it multiplies with Rally boosts. *Works with: Every neighbouring tower.* | none | Thin ice-blue lines (rope and buckets, copper pipes, light conduits) to each cooled tower; frost on their barrels. | small; recompute() pass beside the Rally loop |
| 4 | **Anchor** | Big enemies and bosses feel its slow and take 3x pulse damage. | Against large enemies (r >= 0.2) and bosses: bosses take 75% of its slow instead of 50% (85% cap holds, never frozen); its pulse damage on them x3 and not reduced by crowd falloff. | none | Chains, tar strands or wire drawn from the tower to big enemies in the field; a heavy clank. | small; slowE parameter, branch in fireCryo |
| 5★ | **Shared Chill** | Towers within 2.5 tiles carry its cold: their hits slow and expose. | Every tower within 2.5 tiles applies this Snare's slow (its current value, 1.0 s) and its Brittle Exposed on every hit, wherever that hit lands. *Works with: Every neighbouring tower; best with Marksman and Longshot Shooters.* | none | Those towers' shots get an ice-blue edge; frost links pulse from the Snare to them. | medium; slowE + Exposed per hit for flagged towers |

**C. Tide**: Reach and shove: drags the swarm back and throws its field far away. Glyph: wave arrow pointing back.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Undertow** | Pulses shove enemies back along the lane a little. | Each pulse Shoves every non-boss enemy in range back 0.12 tiles (shared Shoved budget). *Works with: Plague pools, Bombard blasts.* | none | The ring contracts inward instead of expanding; enemies jolt back; a low whump. | small; e.d -= push, Shoved budget |
| 2 | **Long Throw** | Throws its field onto the lane up to twice its range away. | It aims at one enemy within range x2 by its targeting mode (First, Strong, Last, Thickest) and centres its pulse there with radius range x0.65. Every pulse effect applies there. | The field is smaller. | A tar glob, weighted net, caltrop handful, wire bola, nitrogen canister or stasis seed flies out; the ring opens where it lands. | medium; targets() on a longer tile list + query() at the target |
| 3 | **Gather** | Pulses pull enemies ahead of the field back into one tight knot. | Enemies in the field that are closer to the exit than the field's centre are pulled back toward it by up to 0.2 tiles per pulse; lateral offset halved. Never moves anyone toward the exit; Shoved budget; bosses not moved. *Works with: Bombard and Plague (one blast, one pool on the knot).* | none | A spiral ring; dots visibly bunch into a ball. | small; lane distance of the field centre, Shoved budget |
| 4 | **Spreading Chill** | Slowed enemies that die pass their slow to everyone around them. | When an enemy slowed by this tower dies, every enemy within 1.0 tile gets that slow for its full duration and 50% of the pulse damage once. Freezes do not spread. Death queue. | none | A small burst of frost, tar spatter or net fragments at the death. | small; death queue |
| 5★ | **Riptide** | Every 10 s a wave rolls up the lane, dragging everyone back 1 tile. | Every 10 s a wave starts at the field and travels 3 tiles toward the entrance at 6 tiles/s. Every enemy it passes is Shoved back 1.0 tile (bosses 0.3; shared budget) and Slowed 50% for 2 s. | none | A wave rolls up the road: tar flood, sweeping net, caltrop sweep, whipping wire, nitrogen fog wall, a stasis rewind ripple. | medium; moving segment along path, Shoved budget |

**Checks.** Frost kills crowds itself, Brittle makes other towers kill, Tide buys time and reach. Brittle is the obvious 'every cluster wants one' path, so its later tiers lean on neighbours and give little to a lone Snare; Frost is the better pick for a Snare standing alone at a bend. Rapid Pulse and Wide Field multiply if both are taken (range x1.02, three pulses at 0.4 damage), shown in real numbers. Good mixes: Frost 3 + Brittle 2, Tide 2 + Frost 3 (a thrown field that freezes far away), Brittle 3 + Tide 2.

**Dream builds.**

- **Glacier Heart** (Brittle 5): A support ring in the middle of eight guns: the whole bend is exposed, neighbours fire faster, bosses crawl, and every gun within 2.5 tiles slows what it hits.
- **Shatterstorm** (Frost 3 + Brittle 2): A tiny, furious field that freezes every 6 s; frozen enemies take x2 x1.2 and burst into each other.
- **The Riptide** (Tide 5): Sits inside a cluster, throws its field two bends away, gathers the head of each wave into a knot and rolls it back into the guns.

### Marksman (`lance`): 5 picks

Forms: Ballista -> Arbalest Tower -> Sharpshooter -> Sniper Nest -> Rail Lance. Picks at: Build (Ballista), Medieval, Industrial, Modern, Future.

Long-range pierce. Its abilities work on the line: its length, its shape, what happens along it and who it is aimed at. No ability adds shots per second.

| | **A. Lance** (The line itself: longer, split, growing, aimed through the most enemies.) | **B. Executioner** (Boss killer: slow, enormous hits that push big enemies back.) | **C. Painter** (Support sniper: paints enemies for every tower, from anywhere on the map.) |
|---|---|---|---|
| 1 | Horizon | Heavy Draw | Paint |
| 2 | Trident | Heartseeker | Long Watch |
| 3 | Momentum | Pin Down | Afterglow |
| 4 | Line Up | Needle Point | Catalyst |
| 5 | Starburst ★ | Kill Shot ★ | Sweep ★ |

**A. Lance**: The line itself: longer, split, growing, aimed through the most enemies. Glyph: line with a fork.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Horizon** | Shots never stop: they fly on to the edge of the map. | The beam continues past its range to the board edge (grid walk along the ray). Range still decides what it can aim at. Its crowd falloff counts each lane crossing separately (8 per crossing). | none | The shot leaves the screen; a longer arm or barrel. | medium; DDA grid walk instead of t.tiles loop |
| 2 | **Trident** | At the first enemy it hits, the shot splits into three. | At the first enemy hit the beam splits: the centre goes on, two prongs leave at +-20 degrees to the same end length, 60% damage. Each enemy is hit once per shot. | none | A forked bolt, a quarrel bursting in three, flechettes, sabot petals, a prism splitting the beam. | medium; three line tests from the split point |
| 3 | **Momentum** | Each enemy the shot kills makes it 15% stronger for the rest of the way. | Hits are applied in order along each line; every kill adds +15% damage to the hits after it on that line, up to +300%, applied after falloff. | none | The beam is drawn thicker and brighter in steps after each kill. | small; sort hits by 'along', apply in order |
| 4 | **Line Up** | Aims along whichever line will hit the most enemies. | Before firing it tests the line through each of up to 8 candidates from its targeting mode and fires along the one crossing the most enemies (a boss counts as 5); ties go to the mode's favourite. | none | A faint mint aiming line flickers along the chosen line just before the shot; a spotting glass on the tower. | medium; 8 line counts per shot (candE) |
| 5★ | **Starburst** | The shot splits into five, and each one bounces once off the map edge. | Trident makes 5 lines (+-15 and +-30 degrees) at 75%. Every line that reaches the board edge reflects once and flies on to the edge again. At most 10 line segments per shot. | none | A mint starburst that ricochets across the whole board. | medium; line tests + reflection at the board edge |

**B. Executioner**: Boss killer: slow, enormous hits that push big enemies back. Glyph: closing reticle.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Heavy Draw** | Half the shots, each 2.6x as strong and 60% wider. | Fire rate x0.5, damage x2.6, beam width x1.6; the beam lingers 0.4 s. | Fire rate x0.5. | A bigger bolt, a heavy winch, a long capacitor glow; a thick lingering beam; shake 0.1. | small; computeStats multipliers |
| 2 | **Heartseeker** | Always aims at the biggest enemy in range and tears off 2% of its health. | Target priority: boss, then large enemy (r >= 0.2), then its targeting mode. The main target takes +2% of its max health (shield first) on top. The targeting control shows 'Big first' while it applies. | Overrides the targeting mode while a big enemy is in range. | A reticle locks onto the big enemy before the shot; a large crack spark and a % number. | small; custom score in targets(), extra term in fireLance |
| 3 | **Pin Down** | Hits shove big enemies and bosses back along the lane. | Large enemies hit are Shoved 0.35 tiles, bosses 0.2 (shared budget), at most once per 1.5 s per enemy from Pin Down. | none | The enemy jolts and slides back with a dust trail; bolts stay stuck in the boss sprite for a second. | small; Shoved budget |
| 4 | **Needle Point** | Its shots ignore armour, and the first enemy hit always crits. | Every hit ignores armour; the first enemy on the line is a guaranteed crit. | none | A hair-bright core inside the beam; a large crit number on the first enemy. | small; F_PIERCE + forced crit |
| 5★ | **Kill Shot** | With a boss in range it charges 3 s, then hits it for 10x + 6% health. | While a boss is in range its normal shots pause and it charges for 3 s, then fires a Kill Shot at the boss: x10 damage, guaranteed crit, +6% of the boss's max health, Shove 0.4 (budget). Then it repeats. Without a boss it fires normally. | Normal shots pause while it charges. | A mint-white reticle closes on the boss over 3 s; a screen-wide crack; shake 0.4. | small; charge timer on the tower |

**C. Painter**: Support sniper: paints enemies for every tower, from anywhere on the map. Glyph: dot with a brush stroke.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Paint** | Everything the shot hits is Exposed: +15% damage from all for 4 s. | Enemies hit are Exposed +15% for 4 s (shared Exposed: strongest wins, cap 50%). *Works with: Every other tower.* | none | A mint ribbon, signal lamp, laser dot or holo reticle; a thin mint rim on painted enemies. | small; Exposed status |
| 2 | **Long Watch** | Can shoot anywhere on the map; the shot ends 1.5 tiles past its target. | Its targeting range is the whole board. The beam ends 1.5 tiles past the target (with Horizon it goes on to the edge). *Works with: Horizon on the Lance path.* | Loses the long tail behind the target unless it has Horizon. | A tall mast or scope; the range ring is replaced by a small whole-map icon. | small; computeTiles with the board diagonal |
| 3 | **Afterglow** | Shots leave a glowing line on the lane for 2 s that sets foes Burning. | The lane part of each beam stays as a scar for 2 s; enemies on it are Burning at 30% of the shot's damage per second (shared Burning). At most 4 scars per tower, 24 on the board; ticks 4 times a second. | none | A mint scorch line that fades; burning bolts stuck in the ground early, a molten glass line in the Future. | medium; line-zone list modelled on zones |
| 4 | **Catalyst** | Hits set off poison and burning at once; frozen enemies take 2x. | Enemies hit that are Poisoned or Burning take their remaining poison and burn at once x1.5 (the statuses stay on); Frozen enemies hit take x2 from this shot. *Works with: Plague, Snare, Bombard Incendiary, Shooter Firestorm, its own Afterglow.* | none | Green and white flashes along the beam where it crosses poisoned or burning enemies. | small; reads poison / burn / frozenUntil in fireLance |
| 5★ | **Sweep** | Each shot is swept 60 degrees across the lane; paint rises to +30%. | Each shot is held 0.5 s and swept 60 degrees from the target toward the enemies behind it (5 sub-beams, one fan on screen); each enemy is hit once. Paint becomes +30% for 6 s. | none | A lighthouse fan sweeping across the lane. | medium; 5 sub-beams over 0.5 s sharing one shot mark |

**Checks.** Lance is for dense waves, Executioner for bosses and armour, Painter for team play. Heavy Draw makes every other path hit harder per shot but halves the shot rate the Painter's coverage runs on. Long Watch plus Horizon is the named pair (shown as 'Works with' on both cards). Good mixes: Painter 2 + Lance 3, Executioner 2 + Lance 3 (heavy split beams), Executioner 3 + Painter 2.

**Dream builds.**

- **The Meridian** (Lance 5): Each shot splits into five beams that run to the edges and bounce back, swelling with every kill. Mint starbursts across the whole screen.
- **The Executioner** (Executioner 5): Ignores the swarm while a boss is near: a closing reticle, a crack, 6% of its health gone, the boss shoved back.
- **The Painter** (Painter 3 + Lance 2): Fires from anywhere through anything, with Horizon and Trident: a screen-long fan of painted, burning enemies for the rest of the board to kill.

### Rally (`beacon`): 5 picks

Forms: War Drums -> Bell Tower -> Signal Tower -> Radar Tower -> Uplink Spire. Picks at: Build (War Drums), Medieval, Industrial, Modern, Future.

Boosts nearby towers. Number boosts never stack (strongest wins, as today); abilities of different kinds from different Rallies all apply. A Rally never becomes a gun of its own.

| | **A. Drums** (The beat: free volleys and shock rings on a rhythm.) | **B. Banner** (One hero: pours everything into a single tower and hunts bosses.) | **C. Signal** (Reach and network: wider boosts, longer range, linked Rallies.) |
|---|---|---|---|
| 1 | Volley Call | Champion | Broadcast |
| 2 | Shock Ring | Mentor | Lookout |
| 3 | Crescendo | Spotter | Relay |
| 4 | Rout | Hold the Line | Combined Arms |
| 5 | Grand Volley ★ | Ascend ★ | Call to Arms ★ |

**A. Drums**: The beat: free volleys and shock rings on a rhythm. Glyph: drum with rings.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Volley Call** | Every 3 s, every tower it boosts fires one free extra shot at once. | A beat timer of 3 s divided by (1 + this Rally's rate boost). On the beat every boosted tower with a target fires once without touching its cooldown (no Echo roll). | none | A white ring leaves the Rally and every neighbour fires in the same frame; drum, bell, steam whistle, radar ping, crystal chime. | small; timer + list of boosted towers from recompute() |
| 2 | **Shock Ring** | Each beat also sends out a ring that hits for half its towers' average. | On each beat: damage = 0.5 x the average per-shot damage (after boost) of the towers it boosts, to every enemy within its range + 0.5 tiles, with the usual crowd falloff. | none | A sharp white ring; a deep boom. | small; the Snare pulse code with another damage source |
| 3 | **Crescendo** | While its towers keep firing, boost and beat climb to double over 8 s. | A ramp from 0 to 1 rising 1/8 per second while any boosted tower fired in the last second, falling 1/3 per second otherwise. Boost x(1 + ramp), rate part capped at +200% per tower; beat interval divided by (1 + ramp). | Weak at the start of each wave. | The beat speeds up audibly; the aura brightens; the panel shows a live 'x1.6' badge rather than moving numbers. | medium; dynamic boost fields (dynD, dynR) at 4 Hz |
| 4 | **Rout** | The shock ring shoves enemies back and slows them 30% for 1 s. | Shock Ring also Shoves non-boss enemies 0.15 tiles (shared budget) and Slows them 30% for 1 s. | none | Dust kicked back with the ring; enemies stagger. | small; Shoved budget, slowE |
| 5★ | **Grand Volley** | Every 4th beat, every tower it boosts fires 5 free shots in 1 s. | Every 4th beat each boosted tower (the whole network with Relay) fires 5 free shots spread over 1 s, staggered per tower (at most 20 free shots per frame). | none | Every neighbour flashes white; a long drum roll, bell peal, siren, radar sweep or crystal choir. | small; beat counter |

**B. Banner**: One hero: pours everything into a single tower and hunts bosses. Glyph: pennant.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Champion** | All its boost goes to one tower: three times as strong there. | It picks one champion in range (default: most damage dealt; the player can tap 'Make champion' in any boosted tower's panel). The champion gets boost x3; other towers get nothing from this Rally. Rate part capped at +200%. | The other towers in its range lose its boost. | A solid white tether to the champion; a pennant or crown on it; a white core in its shots; a fanfare when crowned. | small; champion id saved on the Rally |
| 2 | **Mentor** | Older towers it boosts get +50% more boost for each age they lag. | For a boosted tower older than this Rally: boost x(1 + 0.5 x age gap). Applies to the champion too. Rate part capped at +200%. | Nothing for towers of its own age or newer. | Small white chevrons, one per age, under the age badge of lifted towers. | small; tower age in recompute() |
| 3 | **Spotter** | Every 2 s marks the toughest enemy within 3 tiles: Exposed +30%. | Every 2 s it marks the enemy with the most health + shield within 3.0 tiles (bosses included) for 4 s: Exposed +30% (shared, strongest wins). *Works with: Marksman and Bombard.* | none | A white diamond reticle over the marked enemy and a dotted sight line; a lock click. Per form: banner, lantern, semaphore, dish, drone. | small; targets() in Strong mode every 2 s, Exposed |
| 4 | **Hold the Line** | While a boss is near, its boost doubles and the boss is marked. | Checked 4 times a second: while any boss is within its range + 2.5 tiles, boost x2 (rate part capped +200%) and Spotter marks that boss first. | Does nothing between bosses. | The banner, lamp or beam flares bright; a war horn when it triggers. | medium; dynamic boost at 4 Hz |
| 5★ | **Ascend** | Its champion fights one age ahead: double power and a white halo. | The champion gets one extra age power step (damage x2) on top of the boost; a Future champion gets x2 as 'Beyond'. | none | The champion shimmers with a ghost of its next form (in the Future, a white halo). | medium; multiplier in computeStats; ghost overlay in the renderer |

**C. Signal**: Reach and network: wider boosts, longer range, linked Rallies. Glyph: antenna with waves.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Broadcast** | Range x2, boost x0.6. Reaches a whole cluster from the back. | Range x2 (1.8 -> 3.6 tiles), boost x0.6. | Boost x0.6. | A taller mast or standard; a wide faint ring. | small; computeStats multipliers |
| 2 | **Lookout** | Towers it boosts see 0.8 tiles farther. | Boosted towers get +0.8 tiles of range, flat (strongest wins): a Snare goes 1.8 -> 2.6, a Marksman 5.0 -> 5.8. | none | Boosted towers' range rings get a white outer band; a small lookout flag on them. | small; recompute() before computeTiles() |
| 3 | **Relay** | Links to Rallies within 3 tiles; their towers get the best boost. | Rallies within 3.0 tiles of a Relay Rally join its network (chaining through other Relays). Every tower boosted by any member gets the strongest boost in the network; the network shares one beat if any member has Volley Call. *Works with: Every other Rally, any path.* | none | Thin white light lines between linked Rallies; a pulse runs along them on each beat. | medium; union-find over Rallies in recompute() |
| 4 | **Combined Arms** | Towers it boosts borrow a trick from each family next to them. | For each family among the towers it boosts, every other boosted tower's hits gain: Snare - Slow 15% for 0.8 s; Plague - Poison 15% of the hit per second; Marksman - 25% of hits ignore armour; Bombard - Cracked 20%; Storm - Charged 2 s; Shooter - every 4th shot +1 target; Treasury next to it - kills Gilded +20%. *Works with: Every family (says which in the panel).* | Wants a mixed cluster. | Boosted towers show tiny pips in the borrowed families' colours; their hits are tinted. | large; a flag per tower read in each fire function |
| 5★ | **Call to Arms** | Every tower on the board gets half its boost, wherever it stands. | Towers outside its range (and network) get 0.5x its boost; strongest wins with every other boost. Towers in range get the full boost. | none | On each change, a white thread flickers from every tower to the Rally; age badges glow briefly. | small; recompute() pass |

**Checks.** Drums makes the cluster act together, Banner makes one tower absurd, Signal spreads the boost wide. Champion is a real loss for a wide cluster and a big gain beside one Marksman or Bombard, so no path is best for every Rally. Good mixes: Drums 2 + Signal 3 (one beat over the whole network), Banner 2 + Drums 3 (a mentored champion that fires on every beat), Signal 3 + Banner 2.

**Dream builds.**

- **The Conductor** (Drums 2 + Signal 3): Cheap Rallies linked across the board share one beat: every 3 s twenty towers fire together and every Rally sends out a shock ring.
- **The Kingmaker** (Banner 5): One champion, kept old on purpose: a Stone Age sling thrower tethered to a crystal spire, boosted x3 x3.5, fighting an age ahead.
- **Command Post** (Signal 3 + Banner 2): A network of cheap Rallies carrying one strong boost across the board, with a mentor for the old towers.

### Plague (`venom`): 4 picks

Forms: Alchemist's Cauldron -> Chem Works -> Toxin Sprayer -> Nanite Hive. Picks at: Build (Cauldron), Industrial, Modern, Future.

What stays behind: pools, poison that lasts, sick enemies that carry it. Four picks, so each tier is about a quarter bigger than a five-pick tier.

| | **A. Carrier** (The disease: sick enemies carry the poison into the swarm.) | **B. Flood** (The ground: fewer, huge pools that crawl, grow and never dry.) | **C. Corrosion** (The melt: strips armour, grows on bosses, and wraps the tower in fog.) |
|---|---|---|---|
| 1 | Patient Zero | Flood | Acid Bath |
| 2 | Long Rot | Creeping Slick | Build-up |
| 3 | Delirium | Corpse Bloom | Wither |
| 4 | Pandemic ★ | Bog ★ | Miasma ★ |

**A. Carrier**: The disease: sick enemies carry the poison into the swarm. Glyph: dot with a haze ring.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Patient Zero** | The enemy it aims at becomes a carrier, poisoning everyone near it. | Every 2.5 s its current target is infected for 6 s: a cloud of radius 0.8 follows it and gives this tower's poison (full strength) to every enemy it touches, every 0.25 s. At most 3 carriers per tower, 24 on the board. Strong targeting makes the biggest enemy the carrier. | none | The carrier glows sick green with a haze drifting behind it; a wet cough. Per form: brew splash, chemical dart, tagged spray, nanites riding it. | medium; carrier list, query() per carrier per 0.25 s, status only |
| 2 | **Long Rot** | Poison clings: enemies stay poisoned 8 s after leaving, not 2. | This tower's poison lingers 8 s after the enemy leaves a pool or cloud (base 2 s). *Works with: Bombard Incendiary and Marksman Catalyst (more poison to set off).* | none | Poisoned enemies keep dripping green; a green tail on bigger dots. | small; per-enemy linger from the source |
| 3 | **Delirium** | Poisoned enemies stumble back up the lane now and then. | Each second a non-boss enemy poisoned by this tower has a 15% chance to walk backwards for 0.6 s at its own speed (counts against the Shoved budget); 2 s before it can stumble again; off at the live cap. | none | Single dots turn round and wobble; a delirious stream. | small; per-enemy timer in moveEnemies, Shoved budget |
| 4★ | **Pandemic** | Carriers that die pass the disease on; 5 carriers with bigger clouds. | When a carrier dies, the nearest enemy within 2 tiles becomes a carrier for the time left + 3 s. Up to 5 carriers per tower; cloud radius 1.1. | none | The haze leaps from the corpse to the next host; the stream fills with green halos. | small; carrier list, death hook |

**B. Flood**: The ground: fewer, huge pools that crawl, grow and never dry. Glyph: puddle.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Flood** | Throws 65% slower, but pools are twice as wide and last 3x longer. | Fire rate x0.35, pool radius x2, pool life x3, poison x1.25. | Fire rate x0.35. | A whole vat tipped over; a huge glug; a lake over a lane corner. | small; computeStats multipliers (fewer zones: a performance win) |
| 2 | **Creeping Slick** | Pools crawl up the lane toward the oncoming swarm. | Its pools move toward the entrance along the lane at 0.35 tiles/s and merge when they meet. | none | Pools slide up the road leaving a wet sheen; a crawling silver-green carpet on the Hive. | small; zone keeps lane distance, path.at each step |
| 3 | **Corpse Bloom** | Each enemy that dies in its pools makes the pool grow and last longer. | Every kill inside: +6% radius (up to 2.5x its starting radius) and +0.5 s life (up to 15 s). | none | The pool swells in pulses; small green blooms where enemies die. | small; pool remembered on the enemy at its last tick |
| 4★ | **Bog** | Pools slow 35% and never dry up while an enemy stands in them. | Enemies in its pools are Slowed 35% (shared Slowed, bosses half). A pool with an enemy inside does not expire (life capped at 20 s). At the pool cap its pools are recycled last. | none | Darker, glossy swamp; reeds, sludge pipes or nanite mesh at the edge; enemies wade with small steps. | small; slowE in zoneStep, expiry check |

**C. Corrosion**: The melt: strips armour, grows on bosses, and wraps the tower in fog. Glyph: dripping drop.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Acid Bath** | Poisoned enemies lose all armour and their shields stop recharging. | While poisoned by this tower an enemy is Cracked 100% (armour 0 for every tower, shields do not recharge); shields take x2 from its poison. *Works with: Shooter and Marksman most of all.* | none | A sizzling overlay on armoured enemies; shields flicker. | small; Cracked status |
| 2 | **Build-up** | Poison grows the longer an enemy stays poisoned: up to 4x after 6 s. | Each second an enemy stays poisoned by this tower its poison rises by +50% of the base, to x4 after 6 s; it resets when the poison ends. | none | The green on the enemy deepens to toxic white-green; a rising hiss on bosses. | small; one field (poisonAge) on the enemy |
| 3 | **Wither** | Poisoned enemies shrivel: max health drops to 60% (bosses 80%). | While poisoned by this tower max health shrinks 5% per second, down to 60% (bosses 80%); current health is clamped; Menders heal only to the shrunken maximum. | none | Withered enemies are drawn a little smaller and paler. | small; maxHp change on the poison tick |
| 4★ | **Miasma** | It also wraps itself in a permanent toxic cloud that never dries. | As well as throwing, it keeps a permanent cloud of radius 1.7 around itself (Pool track scales it) that poisons everything inside at 1.5x its poison per second. One per tower, outside the pool cap. | none | A slowly turning green fog round the tower (one rotated sprite); a hex-cell haze on the Hive. | small; one never-expiring zone per tower |

**Checks.** Carrier spreads poison through the stream, Flood holds ground, Corrosion turns the Plague into a team and boss tool. Carrier and Corrosion multiply each other (carriers spread the status that Acid Bath and Build-up ride on), so Corrosion is the strong second path for either. Good mixes: Carrier 2 + Corrosion 2, Flood 2 + Carrier 2 (long-lived lakes plus carriers that keep the poison going), Corrosion 3 + Flood 1.

**Dream builds.**

- **Black Death** (Carrier 4): Five walking clouds infect the stream; when a carrier falls, the disease jumps on. The lane behind the Hive is full of enemies falling over on their own.
- **The Swamp** (Flood 4): A few huge lakes that crawl up the road, grow with every death and turn to bog; also the cheapest build on the pool cap.
- **The Fog** (Corrosion 2 + Carrier 2): Armour gone and poison building on everything the carriers touch, for eight seconds after: every Shooter down the lane hits bare targets.

### Storm (`tesla`): 3 picks

Forms: Tesla Coil -> Arc Projector -> Storm Lattice. Picks at: Build (Tesla Coil), Modern, Future.

Chain lightning. Three picks, so each tier is about two-thirds bigger than a five-pick tier. 'Jump' is the one word for a hop in every text.

| | **A. Fork** (The tree: lightning splits and leaps across the board.) | **B. Thunder** (The beat: giant slow strikes, bosses hammered, bolts from the sky.) | **C. Static** (The hum: a constant arc that charges enemies for the whole team.) |
|---|---|---|---|
| 1 | Fork | Thunderclap | Arc Welder |
| 2 | Leaping Arc | Rebound | Static Charge |
| 3 | Storm Tree ★ | Thunderhead ★ | Overload ★ |

**A. Fork**: The tree: lightning splits and leaps across the board. Glyph: branching bolt.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Fork** | Lightning branches: every jump splits in two. | The chain becomes a tree: each struck enemy jumps to the 2 nearest unhit enemies within jump range. Falloff per generation, not per hit. Hits per shot capped at 1 + 2 x chain (and 48). | none | A real lightning tree, one batched path per shot; a louder crack. | medium; breadth-first queue in fireTesla, one query per struck enemy |
| 2 | **Leaping Arc** | Jumps reach 3 tiles and cross to other lane rows; kills throw sparks. | Jump range 3.0 tiles (from 1.6); once per shot a jump prefers an enemy on another lane row; range +20%. Enemies killed by its lightning spark a 2-jump mini chain at 40% (at most 3 per shot, death queue). | none | Long arcs over the ground between lane rows; small violet starbursts on kills. | medium; per-tower jump distance, death queue |
| 3★ | **Storm Tree** | The first strike splits in three, every jump in two, with no falloff. | The first generation splits in 3, later ones in 2; damage falloff is switched off; at most 48 hits per shot. | none | A screen-filling violet tree. | medium; Fork queue settings |

**B. Thunder**: The beat: giant slow strikes, bosses hammered, bolts from the sky. Glyph: cloud with a bolt.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Thunderclap** | One giant strike every 2.5 s: 4x damage, +4 jumps, no falloff. | Fire rate x0.33, damage x4, chain +4, no falloff. | Fire rate x0.33. | The tower visibly charges (growing glow and hum), then a thick white-violet bolt; shake 0.25; a thunderclap. | small; computeStats + flag in fireTesla |
| 2 | **Rebound** | Spare jumps strike the main target again; each strike on it adds 10%. | Jumps that find no unhit enemy strike the first target again at 80%. Consecutive shots on the same main target: +10% per shot, up to +100%; resets on a new target. | none | The bolt zig-zags between the target and the sky; it thickens and whitens as the stack grows. | small; chain loop fallback + two fields |
| 3★ | **Thunderhead** | Every 5 s a bolt from the sky strikes the biggest crowd anywhere, 3x. | Every 5 s a full chain with all its abilities starts on the densest lane tile of the board, or on a boss when one is alive (alternating), at x3 damage, ignoring range (shared Skystrike rule). | none | A cloud shadow drifts over the target, then a vertical bolt from the top of the screen; the tower's crown flashes in sync. | medium; density map from bucket counts |

**C. Static**: The hum: a constant arc that charges enemies for the whole team. Glyph: zigzag in a circle.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Arc Welder** | Range x0.6, fire rate x4, damage x0.3; half of armour ignored. | Range x0.6, fire rate x4, damage x0.3, chain -1 (at least 2); its hits ignore half of armour. | Range x0.6, damage per hit x0.3. | A sustained crackling arc flickering between enemies near the tower; one looping buzz per tower. | small; computeStats multipliers |
| 2 | **Static Charge** | Its hits Charge enemies: other towers' hits on them spark arcs. | Enemies it hits are Charged for 3 s (shared). When another tower hits a Charged enemy, an arc jumps to its nearest neighbour within 1.6 tiles for 30% of that hit (credited to this Storm), at most 10 arcs per second per Storm. Its lightning deals +40% to Slowed and x2 to Frozen enemies. *Works with: Shooter (many hits), Marksman; Snare (slowed and frozen).* | none | Charged enemies crackle with violet sparks; other towers' hits throw mini bolts. | medium; Charged status, token bucket per Storm |
| 3★ | **Overload** | Four times a second, arcs strike every enemy in range at once. | On top of its normal shots, every 0.25 s an arc hits every enemy in range (at most 16) for 25% damage, each arc jumping once more. | none | A permanent ring of arcs round the tower; the coil, electrodes or crystals blaze. | medium; inRange() + one query per target per tick |

**Checks.** Fork for dense crowds, Thunder for bosses and board-wide reach, Static for the team and armour. Thunderclap and Arc Welder multiply if both are taken (rate x1.32, damage x1.2, range x0.6, +3 jumps, no falloff), shown in real numbers. Good mixes: Fork 2 + Thunder 1 (giant trees), Thunder 2 + Static 1 (a Charged boss), Static 2 + Fork 1.

**Dream builds.**

- **Hammer of the Sky** (Thunder 3): Giant slow beats on the boss, spare jumps hammering it, and a sky bolt on the thickest knot every 5 s.
- **The Web** (Fork 3): A screen-filling tree with no falloff that leaps between lane rows and throws sparks from every kill.
- **The Grid** (Static 2 + Fork 1): A hum that never stops: everything nearby forked and Charged, and every bullet from the neighbouring guns sparks.

### Treasury (`mint`): 5 picks

Forms: Forager's Hut -> Trading Post -> Mint -> Factory -> Bank Tower -> Matter Forge. Picks at: Bronze, Medieval, Industrial, Modern, Future.

Makes gold. Its abilities tie gold to the lane and the current wave rather than to the Treasury's own size, or turn gold into something else, so a Treasury cannot snowball.

| | **A. Toll** (The lane pays: kills, bosses and gold dust near it pay more.) | **B. Mercenaries** (Gold that fights: payouts hire volleys that strike the swarm.) | **C. Patron** (The long game: cheaper ages, wave harvests, XP and Wonders.) |
|---|---|---|---|
| 1 | Toll Booth | Mercenaries | Patron |
| 2 | Gold Dust | Bounty Hunters | Harvest |
| 3 | Shakedown | Siege Crew | Tuition |
| 4 | Lucky Strike | Paymaster | Jackpot |
| 5 | Golden Road ★ | Private Army ★ | Wonder ★ |

**A. Toll**: The lane pays: kills, bosses and gold dust near it pay more. Glyph: coin on a road.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Toll Booth** | Enemies killed within 2 tiles of it pay double gold. | Kills within 2.0 tiles pay x2 kill gold (strongest Toll Booth wins; Treasury kill-gold bonuses on one enemy cap at x4). | Wants a tile by the lane, where guns also want to be. | A dashed gold arc across the lane (toll gate, turnstile, barrier, scanner gate); kills in it burst into a few coins. | small; per-tile multiplier array read in kill() |
| 2 | **Gold Dust** | Each payout dusts the nearest lane: enemies there slow 25%, pay +50%. | On every payout (the gold is still paid) a dust zone of radius 0.9 lies on the lane point nearest to it (within 3 tiles) for 4 s. Enemies in it are Slowed 25% and Gilded +50% for 3 s. | none | A glittering gold patch on the road; gilded enemies sparkle gold over their ember colour. | medium; one zone per Treasury on the pool code |
| 3 | **Shakedown** | Big enemies and bosses near it drop gold as they lose health. | Enemies r >= 0.2 within 2.5 tiles pay 10% of their kill gold for each 10% of max health they lose there, up to +100%. | none | Coins spill from big enemies as they are hit (capped); a thin gold thread to the Treasury. | small; paid-fraction field, per-tile mask |
| 4 | **Lucky Strike** | One kill in 8 in its zone pays 4x and gilds the enemies around it. | 1 in 8 kills inside its Toll zone pays the x4 cap, and sprays coins that Gild every enemy within 1 tile (+50%). | none | A coin fountain and a slot-machine chime; small screen sparkle. | small; kill() hook |
| 5★ | **Golden Road** | Its dust becomes a permanent gold road 3 tiles long. | The Gold Dust zone becomes a permanent strip along the 3 tiles of lane nearest to it: Slowed 35%, Gilded +75%. Payouts no longer move it. | none | A glittering road in the age's material: gold-sand trail, bronze plates, gilded cobbles, brass rails, gold asphalt, a gold light strip. | medium; capsule zone along path |

**B. Mercenaries**: Gold that fights: payouts hire volleys that strike the swarm. Glyph: coin with crossed blades.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Mercenaries** | Half of each payout hires a volley that strikes the front of the swarm. | The converted share G becomes damage 2 x G x (health per gold this wave), split over 6 shots at the 6 enemies furthest along the lane anywhere. Armour applies; no crits. Pegged to the wave, so it never falls off or runs away. | Half the payout gold. | Gold tracers from the Treasury: sling stones, arrows, bolts, musket smoke, rifle tracers, a swarm of small gold drones. | small; tracer + hurt() on payout |
| 2 | **Bounty Hunters** | Half the volley hunts the toughest enemies; its kills pay double. | 3 of the volley's shots go to the 3 enemies with the most health + shield; enemies killed by the volley are Gilded x2 (within the x4 cap). | none | Gold reticles on the hunted targets. | small; targets() in Strong mode |
| 3 | **Siege Crew** | Volley shots explode, hitting everything within half a tile. | Each volley shot blasts radius 0.5 at full shot damage, with crowd falloff. | none | Small gold bursts where the shots land. | small; query() per volley shot |
| 4 | **Paymaster** | Each payout pays the troops: towers around it fire 20% faster. | Towers within 1.8 tiles get fire rate x1.2. Not a Rally boost: it multiplies with one; strongest Paymaster wins. | none | Coins arc to each neighbour on every payout; neighbours flash gold. | small; recompute() pass |
| 5★ | **Private Army** | The whole payout hires troops: triple the volley, no gold kept. | Mercenaries take the whole payout (no gold from the timer) at ratio 3: about 3x the volley damage of tier 1. Hired troops stand round the tower. | No timer gold at all. | Hired slingers, archers, crossbowmen, riflemen and soldiers stand round it by age; in the Future gold drones orbit it. | small; converter share |

**C. Patron**: The long game: cheaper ages, wave harvests, XP and Wonders. Glyph: laurel.

| # | Name | Card line | Rule and starting numbers | Trade-off | On the board | Build |
|---|---|---|---|---|---|---|
| 1 | **Patron** | Age steps for the towers around it cost 25% less. | Towers within 1.8 tiles pay x0.75 for their age steps (not the Treasury itself). Strongest Patron wins; multiplies with Fire Sale. | No effect unless you advance those neighbours. | A small gold laurel on each patronised tower; their Advance button shows the old price struck through; coins fly into the tower when it advances. | small; age-step price function |
| 2 | **Harvest** | No timer: each cleared wave pays 6 payouts; an early call pays 1 more. | The timer stops. When a wave is cleared it pays 6 payouts; each early call of the next wave pays 1 payout at once. | Nothing while you wait. | The Treasury fills during the wave (baskets, amphorae, sacks, crates, vault counter, ingots) and bursts on clear: 'HARVEST +X'. | small; runDone() and callWave() hooks |
| 3 | **Tuition** | Half of each payout becomes XP instead, at double value. | The converted share G becomes XP = 2 x G x (XP per gold this wave), so perks come sooner. | Half the payout gold. | Payouts float as teal '+XP'; a lamp, scroll or screen glows on the Treasury. | small; addXp() |
| 4 | **Jackpot** | Most payouts are smaller, but one in ten pays eight times as much. | Each payout (gold and converted shares): 90% chance of x0.45, 10% chance of x8 (average x1.2). | Spiky income. | A spinning token over the Treasury on each payout; a jackpot sprays coins with a small shake. | small; payout roll |
| 5★ | **Wonder** | Stops paying gold to build a Wonder; each one gives a free epic perk. | All payout gold goes into Wonder progress 1:1. A Wonder costs 8x the wave gold of the wave it starts in; each next one on this Treasury costs 50% more. A finished Wonder grants an epic perk pick (queued like level-up perks). | No timer gold. | Scaffolding grows on the tile as a ring fills: standing stone, ziggurat, cathedral spire, clock tower, skyscraper crown, alien arch. It stays drawn when finished. | medium; progress state + perk screen call |

**Checks.** Toll multiplies kill gold (fixed per wave), Mercenaries turns gold into damage, Patron turns it into ages, XP and perks. None of them grows with the Treasury's own size. Converters split each payout into equal shares (gold, Mercenaries, Tuition); Private Army and Wonder take the gold share. Good mixes: Mercenaries 3 + Toll 2, Patron 2 + Mercenaries 3, Toll 3 + Patron 2.

**Dream builds.**

- **The Mercenary Company** (Mercenaries 3 + Toll 2): At the bend: every payout a volley of exploding shots hunts the front and the toughest, in a toll zone dusted gold.
- **Wonder of the World** (Patron 5): In the middle of the main battery: cheaper ages next to it, wave harvests, XP, and a Wonder rising every few waves for an epic perk.
- **The Gold Rush** (Toll 5): A lane that turns to gold: double tolls, a permanent slowing gold road, bosses that pay double. Strong, and capped at x4 kill gold per enemy.
## 3. Shared statuses and limits

The designers invented the same effects several times (armour stripping in four families, "takes more damage" in five, pushes in four, burning in three). They are now nine shared statuses. Each enemy carries at most one value of each; the table says how a second application combines. The live-cap rule of game.ts is kept and extended: while 450 enemies are alive, Slowed, Frozen and Shoved do nothing, damage keeps working. The freeze guarantees are untouched (1.5 s frozen, 1.5 s immunity, no bosses, 85% slow cap), and pushes get the same kind of hard limit: a lifetime budget per enemy.

On screen every status has one icon, shown on the card text where an ability sets it and in the reference page's status list. Bosses show their status icons above the health bar; small enemies only get the tint.

### Statuses

| Status | Card text | Stacking | Limit | Bosses | At the live cap | Set by |
|---|---|---|---|---|---|---|
| **Slowed** | Moves slower. Never more than 85% slower. | strongest wins | 85% (MAX_SLOW) | take half the value (Anchor: 75%; Flash Freeze and Standstill pulses: full), always under the 85% cap | ignored while 450 enemies are alive (existing speedOf rule) | snare (all pulses), shooter.longshot.3, snare.brittle.5, snare.tide.4, snare.tide.5, rally.drums.4, rally.signal.4, plague.flood.4, treasury.toll.2, treasury.toll.5 |
| **Frozen** | Held still for 1.5 s, then cannot be frozen again for 1.5 s. | cannot stack or extend: a frozen enemy cannot be frozen again until it has thawed and its immunity has passed | 1.5 s frozen, then 1.5 s immune (worst case 50% of the time) | never frozen | ignored while 450 enemies are alive | Deep Freeze perk, snare.frost.1, snare.frost.5 |
| **Poisoned** | Takes poison damage every second, through armour. | strongest wins (existing rule); linger takes the longest | Build-up multiplies up to x4 | full | keeps ticking (damage is never switched off) | plague (pools), plague.carrier.1, plague.corrosion.4, rally.signal.4 |
| **Burning** | Takes fire damage every second for 2 s, through armour. | strongest wins; a single source's burn per second is capped at 3x that tower's per-hit damage | per source: 3x its per-hit damage per second | full | keeps ticking | shooter.hailstorm.5, bombard.siege.2, marksman.painter.3 |
| **Exposed** | Takes more damage from everything. | strongest wins, never adds; a weaker application waits for the stronger to end | +50% | full value (it is meant for them) | unaffected | snare.brittle.1, snare.brittle.5, bombard.siege.4, marksman.painter.1, marksman.painter.5, rally.banner.3, rally.banner.4 |
| **Cracked** | Armour partly or fully gone; shields stop recharging. | strongest wins (highest value); Shred adds up to 50% from its own hits | 100% (armour 0; the 30% damage floor no longer matters) | full | unaffected | shooter.hailstorm.3, bombard.heavy.3, plague.corrosion.1, rally.signal.4 |
| **Shoved** | Pushed back up the lane, a limited distance in its whole life. | adds until the budget is spent, then nothing | 2.0 / 1.2 / 0.6 tiles per life | 0.6 tiles per life and the small per-ability boss values | switched off while 450 enemies are alive, like slows | bombard.heavy.2, bombard.heavy.5, snare.tide.1, snare.tide.3, snare.tide.5, marksman.executioner.3, marksman.executioner.5, rally.drums.4, plague.carrier.3 |
| **Gilded** | Pays more gold when it dies. | strongest wins between gild sources | all Treasury-ability kill-gold bonuses on one enemy together at most x4 | full | unaffected | treasury.toll.1, treasury.toll.2, treasury.toll.4, treasury.toll.5, treasury.mercenaries.2, rally.signal.4 |
| **Charged** | Lightning jumps to it from farther away. | timer refresh only | jump reach 3.5 tiles | full | unaffected | storm.static.2, rally.signal.4 |

- **Slowed**: One slow value per enemy (existing slowE). A stronger slow replaces a weaker one and refreshes; an equal one extends; a weaker one waits until the current one ends.
- **Frozen**: Every freeze goes through one gate, freeze(e): not a boss, not within FREEZE_IMMUNE after its last thaw, not at the live cap. Sets frozenUntil = now + FREEZE_TIME. A frozen enemy also counts as Slowed for every 'slowed' check.
- **Poisoned**: Existing poison field: damage per second, ignores armour, ticked per frame in moveEnemies. Lingers 2 s after the source stops touching it, or the source's linger (Long Rot 8 s).
- **Burning**: New field pair like poison (burn per second, burnUntil, burnSrc), ticked in the same loop. Each new application refreshes 2 s. Drawn as a cool white flame, never orange (the swarm is warm). An enemy can be Burning and Poisoned at once: they are different statuses and both tick.
- **Exposed**: Damage taken x(1 + exposed), applied in hurt() after the crit roll and before armour. A value and a timer per enemy.
- **Cracked**: Armour counts as armour x (1 - cracked) in hurt(); while cracked, shield regeneration is paused. A value and a timer per enemy. Shred builds it up 5 points per hit to its own cap; other sources set their value.
- **Shoved**: Any push or pull reduces the enemy's lane distance and draws from its lifetime budget (field 'pushed'): 2.0 tiles for small enemies, 1.2 for large (r >= 0.2), 0.6 for bosses. One push moves at most 1.0 tile; the same enemy is moved at most once per 0.25 s (pushes in between are dropped). No ability ever moves an enemy toward the exit. Never below the lane start. Mites released by a Splitter inherit its spent budget. An enemy whose budget is spent gets a faint 'slipped free' tint and no longer jolts.
- **Gilded**: Kill gold x(1 + gilded). Toll Booth multiplies on top; Lucky Strike sets the cap. The run perk Bounty and the Treasury Bounty track apply as today, outside the cap.
- **Charged**: Every Storm's jumps reach a Charged enemy from 1.5x its jump range (capped at 3.5 tiles). With Static Charge, other towers' hits on it spark arcs (that Storm's token bucket).
### Shared rules

- **Skystrike (strikes anywhere on the board).** Bombard Skyfall and Storm Thunderhead pick their spot from one density map: the enemy count of every lane tile, read from the existing bucket counts once per step and only when a strike is due. A strike chooses the densest tile, shows a target marker 0.6 s before it lands, and locks that tile against other strikes for 0.5 s so two strikes do not land on one knot. At most 6 board-wide strikes start per second over the whole board; later ones wait a frame. Mercenaries volleys and Long Watch aim anywhere too but use normal targeting (furthest along, toughest), not the map.
- **% of max health.** Effects that take a share of max health (Heartseeker 2% a hit, Kill Shot 6% every 3 s, Wither's floor) hit bosses at the stated value and never more than 6% in one hit. Culling (the run perk) still never executes bosses.
- **Counters.** Every 'every Nth shot' counter (Barrage, Golden Shot, Carpet, The Big One, Skyfall, Flare) counts every shot the tower fires: Echo repeats and free Rally shots included. Counters belong to the tower and survive age steps. Shown as a ring of pips round the base.
- **Timers.** Every 'every N s' timer (Flash Freeze, Standstill, Riptide, Thunderhead, Spotter, Volley Call) runs only while a wave is on the board and is shown as a thin arc on the tower base.
- **Boost-like effects.** Rally boosts: strongest wins (as today). Cool Heads and Paymaster are separate kinds: strongest of each kind wins, then they multiply with the Rally boost. The panel says which source won ('Rate x1.2 from Cool Heads, +34% from Bell Tower').
- **Which statuses switch off at the live cap.** While 450 enemies are alive: Slowed, Frozen and Shoved are ignored (the existing speedOf rule, extended to pushes and Delirium). Damage statuses keep ticking.

### Limits for performance

- **Hits per shot.** At most 48 enemy hits from one shot of one tower, counting pierces, bounces, prongs, tree branches and barrage shots. Beyond that the shot stops.
- **Sub-blasts per shell.** At most 12 extra blasts per shell (bomblets, mini-bomblets, carpet blasts each count). Skip and Aftershock count.
- **Live shells.** At most 400 shells in flight on the board. Past that, new bomblets merge into their parent blast (radius x1.3) instead of flying.
- **Pools.** MAX_ZONES rises from 24 to 32. At the cap, the oldest pool of the same tower is recycled first, Bog pools last. Carriers (5 per tower, 24 on the board), Miasma clouds (1 per tower), Afterglow scars (4 per tower, 24 on the board) and Gold Dust or Golden Road (1 per Treasury) are separate small lists outside the pool cap.
- **Death queue.** Shrapnel, Shatter bursts, Spreading Chill, Arc sparks, Pandemic, Contagion, Chain Reaction and splits share the existing queue and QUEUE_CAP of 120 per step.
- **Tracers.** Per-tower coalescing: at most one tracer per target slot per 1/30 s; above 15 shots a second a tower draws one persistent stream line per target instead. The shared tracer buffer grows from 40 to 96.
- **Beams and bolts.** At most 10 beam segments per Marksman shot; Sweep is drawn as one fan shape. Each Storm shot is one batched polyline set of at most 64 segments; Overload's arcs are one ring.
- **Free shots.** Volley Call and Grand Volley fire at most 20 free shots per frame over the board; the rest go in the next frame.
- **Arcs from Static Charge.** At most 10 per second per Storm (token bucket); an arc never triggers another arc.
- **Sounds.** At most one sound per tower per 60 ms (pitch-varied); one sound per cluster, not per bomblet; one looping buzz for Arc Welder.

### Free improvements (not abilities)

- **'Thickest' targeting mode.** A fourth mode for Bombard, Plague and Storm (and the Snare once it has Long Throw): aim at the lane tile in range with the most enemies, from the bucket counts. It is too obviously right to be an ability.
- **Boost and status readout.** Tower panel line 'Boosted by: Bell Tower +34% (Mentor x2)'; on a Rally, '3 of 8 towers take a stronger boost from another Rally'. Champion and Relay are unreadable without it.
- **Beam falloff per lane crossing.** The Marksman's crowd falloff counts each lane crossing of the beam separately, so longer beams do not get weaker per enemy. Needed by Horizon, cheap for everyone.
- **Same-tower pool recycling.** At the pool cap, recycle the oldest pool of the same tower first, so one Flood tower is not wiped out by another Plague's puddles.
- **Range ring variants.** Dead ring for Artillery, whole-map icon for Long Watch, field marker for Long Throw, toll arc for Toll Booth, drawn when the tower is selected.
- **Damage by source.** The panel shows the tower's damage dealt (already tracked) and, for Plague and Storm, the share from statuses and arcs.
- **Tracer coalescing.** See limits; worth doing before any ability ships because Hailstorm makes it necessary.

### Renames in the existing game

| Now | Becomes | Why |
|---|---|---|
| Cluster Shells (perk) | Blast Powder | Clashes with the Cluster path and Cluster Bomb. New text: 'Bombards +25% damage, +10% blast radius'. |
| Railgun (perk) | Deadeye | Must read for a Ballista too, and the Future form is already called Rail Lance. 'Marksmen +35% damage, wider shots'. |
| Perk texts naming old towers | family names | Pulse, Nova, Cryo, Tesla, Lance, Venom, Beacon, Mints become Shooters, Bombards, Snares, Storms, Marksmen, Plagues, Rallies, Treasuries in every perk description. |
| Deep Freeze (perk) | keep the name | Text becomes 'Snares +40% damage, 6% chance to freeze (Frozen)'; it uses the shared freeze gate. |
| Twin-Link (perk) | keep the name | Text 'Shooters hit +1 extra target, +15% damage'; it adds to Double and Triple Shot. |
| Bounty (Treasury track) | Tithe | Optional: the track and the run perk are both called Bounty. |
| Rally 'Shockwave' (designer name) | Shock Ring | The Bombard keeps Shockwave. |

## 4. The picks in play

### The rules

1. **The pick is part of the purchase.** When a tower has its five upgrades for the age, its upgrade buttons give way to one button, "Advance to Catapult · 1,240". Tapping it opens the pick sheet and pauses the game. Nothing is spent yet. Taking a card pays, advances the tower and applies the tier in one step. The same tap never opens and confirms.
2. **Plans: a remembered path per family and pick.** Each family has a plan of up to five slots, one per pick ("Shooter: A A B A C"). The sheet has a "Remember for Shooters: pick 2 -> Volley" box. When a tower advances and its family's plan has a path for that pick, the Advance button carries a small chip ("Plan: Volley II") and one tap pays, advances and takes that tier, with no sheet. A toast shows what was taken, with "Change" (see open decision 2). Plans are shown and edited on the reference page and cleared there.
   - The box is pre-ticked when the family has no plan for that pick yet, and unticked when the player picks something other than the plan, so one special tower does not overwrite the plan.
   - Because the plan is per pick number and every path has as many tiers as the family has picks, a plan can never point at a full path.
3. **Deciding later.** "Later" on the sheet pays and advances the tower at once (it gets its new form and power step) and banks the pick. A banked pick never expires and costs nothing but the missing ability. The tower shows a pulsing "!" on the board, its panel shows "1 pick waiting", and the HUD shows "2 picks waiting" when any tower has one; tapping the HUD counter selects the next such tower. Several banked picks on one tower are taken one sheet at a time.
4. **Build picks for late families.** Building a Marksman, Rally, Plague or Storm pays as today. If the plan has slot 1, the tier is applied with a toast; otherwise the sheet opens straight after placing, with "Later" available. Its header says why: "Marksmen start in the Bronze Age, so they pick when built."
5. **x10 and Max never cross an age step.** Bulk buying stops at the fifth upgrade of the age and the button becomes "Advance". Advancing is always its own tap (it is the expensive purchase and carries the pick). From the Future form on, upgrades are unlimited and x10/Max work as today.
6. **One sheet at a time, in this order.** (a) the ability pick the player just triggered; (b) the epic perk pick if this advance raised the tech level (with the unlock toast for the new families); (c) any waiting level-up perks. A sheet with more behind it says "1 more pick after this" in its header. A level-up never opens a sheet on top of an ability sheet; it waits as a badge (see open decision 3).
7. **Selling** a tower loses its picks, banked ones included.

### How many decisions and interruptions

Decision points that exist: Shooter, Bombard, Snare, Treasury, Marksman and Rally 5 each, Plague 4, Storm 3: **37 (family, pick) points per run at most**.

A typical good run, reaching about wave 150 with 28 towers (my assumption for scale):

| Family | Towers | Picks per tower (avg) | Picks |
|---|---|---|---|
| Shooter | 8 | 3.5 | 28 |
| Bombard | 5 | 3.5 | 18 |
| Snare | 4 | 3 | 12 |
| Treasury | 2 | 4 | 8 |
| Marksman | 3 | 3.5 (1 at build) | 10 |
| Rally | 2 | 3.5 (1 at build) | 7 |
| Plague | 2 | 3 (1 at build) | 6 |
| Storm | 2 | 2 (1 at build) | 4 |
| **All** | **28** | | **about 93** |

- **Real decisions: about 35.** The first tower of each family sets the plan as it goes (up to 32 points actually reached in such a run), plus a handful of deliberate one-offs (a second Shooter built as a Lighthouse instead of a Lawnmower).
- **Interruptions: about 35, all opened by the player's own tap.** Every sheet comes from tapping Advance, a build, or a banked "!". No ability sheet ever appears on its own.
- **The other 58 or so picks are one tap** on the Advance button with a toast, no pause, no reading.

For comparison, the designers' random draw with a reroll would have been about 93 fresh sheets, each with three new cards to read.


## 5. Screen specifications (390 x 844 portrait)

Shared conventions for all three screens:
- Safe areas: 47 pt at the top, 34 pt at the bottom. Side margin 12 pt. Touch targets at least 44 x 44.
- Type: titles 17/22 semibold; card tier names 17 semibold; body 14/19; numbers 13 tabular figures; labels 11/13 caps, +4% letter spacing; muted text #8A94A6.
- Surfaces: sheet #0E1420 at 96%, cards #161E2C, borders white at 10%, corner radius 12 (sheets 16 at the top).
- Colour: each family uses its role colour; its three paths use the three tints in the JSON (`colour_hint`: A = role colour, B = lighter, C = deeper) and, more importantly, their glyphs. Gains are drawn in the path tint and bold; losses in muted grey with a small down triangle. No warm colours on the player's side except gold for prices (the swarm is warm).
- Every info route has a tap; long-press (0.5 s) is only a shortcut for the same thing.

### 5.1 Pick sheet

Opens from: the Advance button (without a plan, or via the plan chip), a banked "!" pick, a build pick. The game is paused while it is open.

**Board above the sheet (y 47 to 232).** Dimmed to 60% except the advancing tower, its role ring and its range ring. If the tower would sit under the sheet, the board is drawn shifted up by whole rows (200 ms ease) so the tower sits at about y 140; it shifts back on close. When a card is selected, the tower plays a 1.5 s looping ghost preview of the tier on the real board (the range ring animates from old to new radius; the new shot pattern, blast or field plays against the nearest enemies; nothing is simulated).

**Sheet (y 232 to 810), top to bottom:**

| y | Height | Element | Content and behaviour |
|---|---|---|---|
| 232 | 14 | Grabber | 36 x 4 bar centred at y 238. Dragging the sheet down past 80 pt = Close. |
| 246 | 52 | Header | Left: 44 x 44 portrait of the new form on its role ring. Title "Archer Tower" (17). Below it, 12 muted: "Shooter · Bronze Age · pick 1 of 5" (build picks: "pick 1 of 5 · chosen when built"; queued: "· 1 more pick after this"). Right: (i) 44 x 44, opens the reference page on this family; x 44 x 44, Close. |
| 298 | 28 | Build strip | "BUILD" label (11 caps), then the three paths in order: glyph 12 + one 6 pt dot per tier (filled = owned). Shows the tower's current split at a glance. |
| 332 | 116 | Card A | see card layout |
| 454 | 116 | Card B | |
| 576 | 116 | Card C | |
| 698 | 36 | Remember row | 24 pt checkbox + "Remember for Shooters: pick 2 -> Volley". The space is always reserved; the row appears once a card is selected, so nothing jumps. |
| 742 | 50 | Buttons | Left, secondary, x 12, width 110: "Later". Right, primary, x 130, width 248: "Choose a path" (disabled) until a card is selected, then "Take Triple Shot · 1,240" (age-step price; no price for build or banked picks). Not enough gold: disabled, "Need 310 more"; "Later" is then disabled too. |

**Card layout** (366 x 116, padding 12, 6 pt gap between cards):

| Row | y in card | Content |
|---|---|---|
| 1 | 12, 20 tall | Path glyph 20 in the path tint; path name in 11 caps tint ("VOLLEY"); right-aligned: tier pips, one 8 pt circle per tier (owned filled, the offered one outlined and pulsing, later ones grey); at the far right a 44 x 44 "?" hotspot. Tags left of the pips when they apply: "PLAN" (the family plan says this path for this pick), "LAST" (chosen last time for this family and pick, when there is no plan). |
| 2 | 36, 22 tall | Tier numeral chip ("II", 11) + tier name 17 semibold ("Triple Shot"). Showpiece tiers add a small "★ Showpiece" chip. |
| 3 | 60, 38 tall | The card line, 14/19, at most two lines (80 characters fit). |
| 4 | 98, 16 tall | Numbers in 13 tabular, from the tier's `card_numbers` with this tower's real values: "Targets 2 → 3 · DPS 96 → 144". Synergy tiers end with a muted "Works with: Snare". |

Card states: unselected (1 pt white 10% border); selected (2 pt border and 10% fill in the path tint, the board preview plays); a path that is complete (cannot happen with these ladder lengths, but specified) collapses to a 44 pt row "Volley complete".

**Taps:** a card selects it (a second tap does nothing); "?" or long-press opens that tier's detail (5.3) over the sheet; the primary button pays, advances, applies, closes the sheet, and shows a 48 pt toast above the tower panel for 4 s ("Archer Tower · Triple Shot", with "Change" if allowed); "Later" pays, advances and banks the pick; Close or drag-down spends nothing (a build or banked pick stays banked).

### 5.2 Tower panel

Slides up from the bottom as today, 420 pt tall (y 390 to 810), scrolling inside if a row is expanded. Order:

| Height | Element | Content and taps |
|---|---|---|
| 52 | Header | Portrait 40; form name 17 ("Archer Tower"); age chip ("BRONZE", 11 caps, role-colour outline); right: Sell (44) and Close (44). |
| 24 | Stats | 13 tabular: "Dmg 42 · 4.0/s · 2.4 tiles · DPS 168". Below it, when boosted, one 11 muted line: "Boosted by Bell Tower +34% (Mentor x2) · Cool Heads x1.2". |
| 40 | Waiting pick (only when banked) | Role-colour bar: "1 pick waiting · Choose". Tap opens the pick sheet. |
| 3 x 40 | Paths | One row per path: glyph 20; path name 13 (84 wide); sockets, one 22 pt circle per tier with 6 pt gaps (5, Plague 4, Storm 3); right-aligned, the next tier's name in 12 muted ("next: Ricochet"). Sockets: owned = filled path tint with the roman numeral in dark 10 pt; next = dashed outline in the tint; later = grey outline at 20%; the showpiece socket carries a tiny star. Tap a row: it expands 64 pt below with the owned tiers ("I Double Shot · II Triple Shot") and the next tier's card line; tap again to collapse; one row open at a time. Long-press a socket: that tier's detail. |
| 44 | Age progress | "Bronze upgrades" + five 10 pt pips (filled per upgrade bought in this age) + "3/5 · then Advance to Repeating Crossbow". At 5/5 this row becomes the Advance button (full width, 48 tall): "Advance to Repeating Crossbow · 1,240", with a chip at its right end "Plan: Volley III" when the plan has this pick. Tap the button: with a plan, pay, advance and take the planned tier (toast); without, open the pick sheet. Tap the chip: open the pick sheet anyway, to choose differently. In the Future form the row reads "Future form · upgrades unlimited". |
| 36 | Targeting | Segmented control: First / Strong / Last, plus Thickest for Bombard, Plague, Storm and a Snare with Long Throw. Heartseeker shows the control disabled with "Big first". A Rally with Champion shows "Make champion" instead on its boosted towers' panels. |
| 3 x 56 + 36 | Upgrade tracks | The existing three track buttons and x1 / x10 / Max. At 5/5 they are greyed with "Advance first". |

**On the board** (every tower, not only the selected one): under the age badge, three groups of 3 pt dots in the path tints, one dot per owned tier, so a player scanning 40 towers reads "3·2·0" at a glance. A showpiece adds a second thin role ring under the tower. A banked pick shows a 12 pt pulsing white "!" at the tower's top right.

### 5.3 Reference page ("Abilities")

Opens from: the pause menu ("Abilities"), (i) on the pick sheet (on that family), "?" on a card or a long-press on a socket (straight to that tier's detail). Full screen over the paused game; every family is readable at any time, also before it is unlocked.

| y | Height | Element | Content and taps |
|---|---|---|---|
| 47 | 52 | Header | Close (44) left; "Abilities" 17 centred; right: "Statuses" (44 tall text button) opens the status list. |
| 99 | 48 | Family tabs | Eight chips 88 x 36 in a horizontal scroll (family glyph 16 + name 13), selected chip filled at 20% in its role colour with an underline. Not yet unlocked: still selectable, sub-label "from Bronze". Opens on the family you came from. |
| 147 | 44 | Family line | The family summary (13 muted, two lines) and "5 picks: Bronze → Future" or "4 picks: at build → Future". |
| 191 | 44 | Plan row | "PLAN" label, then one 28 pt slot per pick showing the planned path's glyph and letter or an empty dash; right: "Edit" and "Clear" (44 each). Edit mode: tapping a column header appends that path to the plan; "Undo" removes the last slot; "Done" saves. |
| 235 | 64 | Column headers | Three columns 116 wide with 9 pt gaps (12 + 116 + 9 + 116 + 9 + 116 + 12 = 390): glyph 20, path name 14 semibold, identity line 11 muted on two lines. |
| 299 | 5 x 96 (scrolls) | Tier grid | Rows I to V (IV for Plague, III for Storm), each three tiles 116 x 88 with 8 pt gaps: tier numeral chip, tier name 14 semibold (two lines), card line 11 muted (two lines, truncated). Showpiece tiles: double hairline border and ★. Opened from a tower: its owned tiles are filled at 25% in the path tint, its next tiles outlined in the tint. |

**Tier detail** (bottom sheet, 540 tall, from a tile, a "?" or a socket): preview loop 160 tall at the top (the same ghost animation as the pick sheet, on a neutral strip of lane); tier name 20 and "Volley · II"; the card line 15; "How it works" with the full rule (14, scrolls); a numbers block, at this tower's real values when opened from a tower, otherwise at the family's base values for each form; the trade-off line if any; "Works with" chips (tap: jump to that tile, in another family if needed); status chips (tap: the status in the status list). Buttons: Close; in plan edit mode, "Add to plan".

**Status list** (from "Statuses" or a status chip): nine rows, 64 tall each: icon 24, name 15, the one-line card text, and one 12 muted line with the stacking rule and what bosses get (from the statuses table in section 3).


## 6. Open decisions for the player

1. **Should "Remember" be ticked for you?** Recommended: yes when the family has no plan for that pick yet, no when you pick against an existing plan. Alternative: always unticked, so you only ever get a plan on purpose (more sheets, about 60 more taps per run).
2. **Can a pick be undone?** Recommended: "Change" on the toast and in the panel lets you re-pick a tower's most recent tier for free until the next wave starts; after that it is permanent, and selling is the respec. Alternatives: no undo at all, or a paid respec of any tier at any time.
3. **Level-up perks: pop up as today, or wait?** Recommended: they wait as a HUD badge and open in the gap between waves or when you tap the badge; they never open over an ability sheet. Alternative: keep today's immediate pop-up, queued behind any open ability sheet.
4. **Showpieces: any number on the board?** Recommended: yes, no limit, because the point is "become super strong". Alternative: one of each showpiece per board, as in Bloons TD 6, which forces variety but turns a power fantasy into a puzzle.
5. **How strong is a Treasury's own age step?** Recommended: income x1.6 per age step instead of the roughly x2 other towers get, so a Treasury's next age step always pays back more slowly than the last (the no-snowball guarantee); its abilities are where it gets exciting. Alternative: x2 like everything else, and watch for "Treasuries first" runs.

## 7. What was dropped or changed from the designers' shortlists, and why

- **Random draws, rerolls, "Rank II" cards and age gates (all four Stone and late designers).** Replaced by the fixed ladders: ranks became tiers, age gates became tier order, and a reroll has nothing to soften.
- **Cards offered only when you own another family** (Bombard Shatter and Gas Ignition, Snare Conductive and Toxic Frost, Marksman Shatter and Catalyst, Storm Superconductor and Charged Toxin). Not allowed. The useful ones were folded into tiers that pay off alone: Gas Ignition into Incendiary (Bombard Siege 2), Superconductor into Static Charge (Storm Static 2), Catalyst kept with its own Afterglow to set off.
- **Bombard Shatter.** Dropped: the Snare's Shatter already makes frozen enemies take double from every tower; two "Shatters" would confuse.
- **Rally Quartermaster.** Dropped: economy belongs to the Treasury (Patron discounts age steps), and the Rally's three paths are stronger as combat paths.
- **Plague Miasma as a replacement attack.** Changed into an extra cloud on top of the globs (Corrosion 4): replacing the pools would have made every Flood tier worthless in a mixed build.
- **Storm's post-Future "Lattice capstone" pick and four-pick plan.** Dropped in favour of the decided rule (a build pick, three picks, bigger tiers).
- **Snare Blizzard and Cold Snap names, Bombard Heavy Shell and Twin Barrel, Shooter Lock-On, Rally Shockwave.** Renamed to Wide Field, Rapid Pulse, Heavy Payload, Twin Salvo, Focus Fire and Shock Ring, so each name works from Stone to Future and no two abilities share a name.
- **Mutual exclusions** (Hailstorm / Eagle Eye / Scatter Shot, Thunderclap / Arc Welder, Blizzard / Cold Snap, Heavy Draw / Needle). Gone: the opposite trade-offs now sit on different paths and multiply if both are taken, which the card shows in real numbers. Nothing greys out.
- **Treasury rule "at most two converters".** Not needed: only Mercenaries and Tuition can meet on one Treasury; Private Army and Wonder are showpieces of different paths and can never meet.
- **Brought back from the long lists** to fill fifteen tiers per family: Skip Shot, Aftershock, Twin Salvo, Flare, Direct Hit (Bombard); Focus Fire, Shrapnel (Shooter); Thermal Shock, Long Throw, Spreading Chill, Gather (Snare); Line Up, Afterglow, Catalyst, Needle Point, Sweep (Marksman); Crescendo, Hold the Line, Broadcast, Lookout, Ascend (Rally); Delirium, Wither (Plague); Arc Flash inside Leaping Arc, Arc Focus inside Rebound (Storm); Jackpot, Paymaster (Treasury).

## 8. For the programmer: order of work

1. Shared status fields and the freeze gate, the Shoved budget, the per-shot hit cap, tracer coalescing, the 'Thickest' mode (section 3).
2. Tower age, picks, plans and banked picks in the save; the Advance button and the pick sheet.
3. Tiers in the order of their family's first pick, all small ones first (80 of the 111 are small: multipliers, flags in hurt(), timers, recompute() passes).
4. The medium ones grouped by mechanic: line tests (Piercing, Golden Shot, Horizon, Trident, Starburst, Sweep), the death queue (Shrapnel, Shatter, Spreading Chill, Pandemic, sparks), zone lists (carriers, scars, Gold Dust, Golden Road, Riptide), the density map (Skyfall, Thunderhead), the Fork queue.
5. Combined Arms (the one large tier) last.
