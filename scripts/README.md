# Scripts

None of these is part of the live app. They measure it, or save real runs for it to show. All but `replay` spend a little Hedra money.

| Script | What it does |
|---|---|
| [`replay.ts`](replay.ts) | `npm run replay`: today's rules over saved model replies. No key, no cost. Runs on every push |
| [`smoke.ts`](smoke.ts) | `npm run smoke`: a few real messages, with every rule printed |
| [`falseAlarms.ts`](falseAlarms.ts), [`cases.ts`](cases.ts), [`report.ts`](report.ts) | `npm run false-alarms`: wrong holds and missed mistakes, live |
| [`groupRun.mjs`](groupRun.mjs) | One set of messages to six languages, saved in `testdata/` |
| [`saveReplies.ts`](saveReplies.ts), [`label.ts`](label.ts) | Save the replies that `replay` reads |
| [`saved-runs/`](saved-runs) | Make the dated examples that the site shows when the day's budget is used up |

The results are in [accuracy](../docs/accuracy.md).
