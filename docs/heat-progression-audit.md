# Cold progression: no fixed-cap automatic matches

Baseline 934dfff had a recovery equilibrium: under a mixed skill proxy, all 100 seeded 5- and 8-person games in the previous 100-room audit were still running. This proposal changes **heat only**, never correctness or answer availability.

## Rules of the tested policy

- 3 sparks initially. A safe guest never loses heat in a regular room. A threatened warm guest who genuinely succeeds keeps their current heat, but does not restore it.
- Frozen guests still answer and earn points. Two genuinely successful, positive-reward rooms earn **one** thaw per guest per match (to one spark); further freezing cannot be undone. The two successes need not be consecutive.
- A single protective mitten may be earned on a successful threatened trial at one spark in a memory or word room; it absorbs one whole failed trial. It cannot be earned twice or after the one-time thaw. With exactly two guests, both start with their one mitten to balance short games.
- Count consecutive rooms without a net decrease in warm population. After three, announce a special storm **before the next room briefing**. For that trial all warm guests are at risk, even if they answered trivia correctly. They have the same valid path to keep their warmth: actually succeed in the upcoming challenge. Correct trivia itself never costs heat, nor does a good challenge result.
- Storm pressure starts at one spark per failed threatened trial; after 3 quiet rooms it becomes two, after 4 it becomes three. The severity cannot increase beyond three. The special storm trial repeats until the warm population reaches half of the population at its onset (rounded down), with a minimum target of one; it then returns to ordinary vulnerability. This quota **does not execute anyone**: it only determines how long the announced trial modifier lasts. All-correct groups can keep playing indefinitely.
- Prefer the `boxes` or `unique` room from the already remaining, permitted, shuffled cycle when the storm is active. Do not duplicate rooms or ignore the editor. Exclude `auction` from the all-warm storm: it has at most one successful guest, so a group cannot all solve it. If other future minimum-one-loser games are added, add them to `stormExcludedRooms` as well. If the editor allows only an excluded room, run its ordinary rules and keep the storm pending.
- Automatic finale still starts solely at zero or one warm guest, never by a hidden round cap. All guests participate and one winner is selected by existing final logic.

## Actual programmatic playtest

A temporary instrumented 934dfff `Game` used the pure helper at the real `resolveChallenge` hook, actual choices, validation, trials, role state, scores, and `next()` transitions; all test modifications to the server were reverted. 200 seeded matches × 2/5/8 players × four policies = 2,400 per tuning configuration. A 100-room test censor is **only a measurement boundary**, never production behavior. The final tested configuration is `HEAT_RULES`.

| Policy | 2 players median / p90 | 5 players median / p90 | 8 players median / p90 |
|---|---:|---:|---:|
| Blind fallback | 5 / 6 | 5 / 8 | 6 / 9 |
| Mixed (65% knows quiz + guess otherwise, 72% puzzle solve) | 8 / 13 | 14 / 20 | 19 / 26 |
| High (85% knows quiz + guess otherwise, 90% puzzle solve) | 13 / 30 | 19 / 32 | 25 / 33 |
| Perfect coordinated group | >100 | >100 | >100 |

P95 mixed: 16/21/28, high: 32/35/37. All 600 mixed and all 600 high runs entered finale before the 100-room censor; all 600 perfect runs stayed warm and did not reach finale by 100. These are **behavior policy proxies, not observed human enjoyment or elapsed minutes**. Social rooms use independent hidden choices except for the coordinated group, and randomized ordering uses a simple randomized comparator as in the measurement script. The previous tuning without the storm group quota reached mixed 6/19/24, high 9/25/32; the quota reduces long tails while still requiring actual failure. With no storm-wide event, even no farming and one thaw medians were mixed 9/37/49, so independent attrition alone was insufficient.

## Integration contract

1. `start`/`reset`: `this.storm=newStorm()` and for each player `const h=initialHeat(this.players.length); p.sparks=h.sparks; p.heatLedger=h.ledger; p.effects.shield=h.shield;` *after* resetting effects. No changes to scores, quiz correctness, or final ranking.
2. Automatic `appendAutomaticRound`: after populating/shuffling/avoiding seam of `this.roomCycle`, choose `const i=stormRoomIndex(this.roomCycle,this.lastRoom,this.storm); const room=this.roomCycle.splice(i,1)[0];`. Keep the actual last-room and variant records. Fixed editor mode may keep its prescribed order.
3. At the end of a quiz, do not bypass the storm trial for an all-correct group if `stormTrialForRoom(this.storm,this.roomPlan[this.index]?.id)`. The ordinary quiz verdict should always report correctness and preserve ordinary quiz vulnerability; it can mention a pending weather trial separately.
4. At `newChallenge`, snapshot `data.stormTrial=stormTrialForRoom(this.storm,room.id)` (include in `challenge` public state). Expose current `heatStatus(this.storm)` to both TV and phone. For the special challenge use heat risk `p.atRisk || (data.stormTrial && p.sparks>0)` **without confusing asymmetric room role selection**. For existing symmetric rooms it is equivalent to marking all warm guests `atRisk` before input, as simulated. For future safe/vulnerable roles, keep normal quiz role assignment separate from heat-risk indicator (or exclude that room until every player has a possible successful outcome). Announce the event before the timer starts and label the room's failure rule with actual current `storm.loss`.
5. At `resolveChallenge`, capture `warmBefore=this.players.filter(p=>p.sparks>0).length` **before** mapping results. For each `p`: `const heat=heatOutcome({sparks:p.sparks,atRisk:wasRisk,good:ok,rawPoints,shield:p.effects.shield,roomId:room.id,ledger:p.heatLedger,storm:this.storm})`; apply `p.sparks=heat.sparks; p.heatLedger=heat.ledger; p.effects.shield=heat.shield`. Consume result flags `shieldUsed`, `shieldEarned`, `rejoined`, `kept`, `reviveProgressed` to generate truthful reason text and effect changes. Keep `sparkDelta=heat.delta`, `wasRisk` and existing score/item effects; remove old warm recovery and recurring shield code. After processing **all** entries, `this.storm=advanceStorm(this.storm,warmBefore,this.players.filter(p=>p.sparks>0).length)`; snapshot old pressure/used loss inside the result separately from next pressure. This prevents order-dependent outcome mutation.
6. Public state may expose `p.heatLedger.reviveProgress/reviveUsed` but never the private answer or solution. `heatStatus` returns `stage` (1–3), `label`, `loss`, `trial`, and `trialTarget` (the warm-population target), and current stalled rounds. Phone and TV must show progress `0/2`, `1/2` or `Отогревался один раз`; frozen actor still answers. Keep finale trigger unchanged.

### Narrator/event beats

Opening: «У каждого три искры. Верный ответ в опасной комнате сохраняет тепло, но не восстанавливает его. Замёрзшие не выбывают: два пройденных испытания дают им один шанс отогреться».

Two guests: «На двоих было по варежке. Она спасает от одного провала; второй не выдадут».

Storm start (before room rules): «Метель усилилась. В этом испытании тепло рискует потерять каждый незамёрзший гость. Удачный ответ его сохранит. Провал стоит двух искр».

Stage 3: «Ледяная буря. Теперь каждый провал под угрозой забирает до трёх оставшихся искр. Верные ответы по-прежнему спасают».

Storm ongoing: «Буря не стихла. Пока вы все справляетесь, никто не теряет тепло. Она ослабеет, если тепла останется не больше [target] гостей».

Rare shield: «На последней искре вы нашли варежку. Один провал она выдержит». On use: «Варежка спасла вас. Больше её нет».

Frozen progress: «У вас уже один шаг к отогреву. Пройдите ещё одно испытание». Thaw: «Лёд треснул. Это ваш единственный шанс вернуться». After second freeze: «Лёд не растает снова, но вы всё ещё можете победить в финале».

Never hold a room result hostage for a minimum number of deaths or falsely announce that a correct quiz answer directly caused lost heat.

## Integrated 17-room audit (2b62b4d + public-observation bot update)

Re-ran `node scripts/audit-heat-progression.mjs` on the actual integrated server with 17 distinct rooms, the real heat progression, all game validators, and complete final races/tie-breaks for finite matches. The statistical model intentionally knows a configurable percentage of trivia and language answers; this is **separate from live TestBots**, which read only public TV and their own phone state. Radio pairs come from the observed broadcast after `ready`, stock-taking counts visible batches, kitchen sorting uses public tags, snowball uses each guest's own role, and garland rotates actual visible wire tiles. The cooperating policy chooses valid solutions and uses cover in the all-hide snowstorm; it does not force the server to resolve a fake loss.

| Policy | 2 players median / p90 / p95 | 5 players median / p90 / p95 | 8 players median / p90 / p95 |
|---|---:|---:|---:|
| Blind fallback | 5 / 7 / 7 | 5 / 7 / 8 | 6 / 9 / 11 |
| Mixed | 8 / 13 / 15 | 14 / 20 / 21 | 19 / 26 / 28 |
| High | 14 / 26 / 31 | 19 / 35 / 35 | 26 / 36 / 37 |
| Perfect coordinated group | >100 | >100 | >100 |

- 2,400 seeded matches (200 per policy/player count), 83,832 resolved rooms. Every one of the 17 room types appeared between 4,656 and 5,842 times.
- 1,800 blind/mixed/high matches reached and completed the finale; every match had exactly one winner, every guest remained in the results, and no match ended early with more than one warm guest.
- All 600 fully cooperative matches stayed warm through the measurement censor at 100 rooms. No artificial round limit is in the game.
- In all room results, successful or non-threatened guests never lost heat, no guest thawed a second time, and heat stayed in [0,3].
- Separate live TestBots tests passed 15/15, including 60 complete 17-room games with real engine inputs, reproduction by seed, no self-voting, no early radio submissions, observed versus unseen memory/stock-taking/radio, kitchen and garland from public data, and snowball role/cover. Throwing private getter traps on quiz, tie, dial, memory, inventory, kitchen, garland, word and bluff do not break a live bot.

The high-skill eight-person median moved from 25 to 26 rounds after adding the new rooms, still a bounded observed run distribution absent any production cutoff. Actual human amusement and difficulty require a human party; these are deterministic policy proxies, not audience survey data.
