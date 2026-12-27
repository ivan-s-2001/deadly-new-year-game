# Последний игрушечный рейс — isolated room experiment

## Reference, not reproduction

- [Черёмуха, 25 December 2026](https://cheremuha.com/2026/12/25/v-zdanii-rybinskogo-vokzala-ustanovili-maket-zheleznodorozhnoj-stancii.html): Rybinsk's waiting hall received an operating 2.2 × 2 m model at scale 1:87, with steam, diesel and railbus miniatures. The invented exhibit deliberately borrows only this local fact. The stage and all props are original, generated assets; no externally sourced image or audio is included.
- [Jackbox TMP3 dev diary #2](https://www.jackboxgames.com/blog/TMP3-Dev-Diary-2): useful transferable principles are making a mechanic physically meaningful in context, using the phone as a new form of controller, and testing fairness/replayability. The scheduling puzzle below is original; it is not a Jackbox mini-game or a real railway dispatch simulation.

## Gameplay

Every guest has a private toy clock with seven time slots and three trains whose toy travel lengths and arrival windows are printed. Tap a start time; occupied time fills automatically. One toy tunnel, so overlapping slots stop both trains. Leaving a miniature parked is allowed. The television shows the exhibit and the same public timetable, but never live private draft selections. At the reveal, the top submitted example (identified by guest name) is staged using separate toy sprites, then its actual outcome remains on paper. Other guests' independent outcomes are in the server result entries.

Each completed model train earns 70 points; three earns a 40-point bonus (max 250); two on time is the survival threshold. No speed/latency bonus. Timeout and an explicitly empty plan both score zero but are distinct in the record. Multiple feasible schedules exist for each of the 12 cases (2–5 complete schedules and 19–26 two-train rescue schedules). Exhaustive discrete oracle verifies overlap/arrival arithmetic and every legal plan, with server-side validation on 2/5/8 players.

## Integration API

Standalone `src/train-dispatch-room.mjs`: `TRAIN_DISPATCH_ROOM` (legacy `sequence` ID), `TRAIN_DISPATCH_SECONDS=30`, `TRAIN_DISPATCH_VARIANTS` (sequence-01…12), `createTrainDispatch(variant,rng)`, `trainDispatchPublic(d)`, `validateTrainDispatch(d,value)`, `evaluateTrainDispatch(d,value)`, `resolveTrainDispatch(d,answers,players)`; challenge kind `train-dispatch`. Answer is `[startA,startB,startC]`, starts are zero-based integer or null (park). UI uses 1–7 printed times. All data needed to solve is public; no secret solution list. The result meta includes private plans only after reveal. `trainDispatchTV(c)`, `trainDispatchPhone(c,draft)`, `updateTrainDispatch(c,draft,root)`, `bindTrainDispatch(c,draft,onDraft,submit,root)`, `trainDispatchReveal(s,r)` in UI module and separate CSS. Root must add explicit duration and progress max, reset per-turn draft, route by kind, update voice/rules and choose room-specific `scene-train-station-hall.webp` for actual room (station exterior remains establishing shot). Never share drafts in public state.

## Verification boundaries

Standalone module and theatre fixture, not the integrated game or a human playtest. No main-branch/publish action. The 30-second budget is a conservative proposed duration; measure with real players before release. Reduced-motion mode retains the authored final state without journey movement.
