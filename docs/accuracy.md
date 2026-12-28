# How well Dūta checks a message

Two things can go wrong. A correct message can be held (annoying), or a wrong one can be delivered (the thing Dūta exists to stop). Both are counted here. All runs went through the live backend with English as the source, into Spanish, Tagalog, Arabic, Chinese, Korean and Hindi. French, German, Portuguese and Japanese have a section of their own.

The messages were written by the author. The translations were read afterwards by Claude, not by native speakers.

## Mistakes planted on purpose

The translator is given a changed sentence ("Order 40 bags" for "Order 14 bags"), and the result is checked against the real one. The mistakes cover "not", numbers, money, dates, times, names and swapped words such as lock and open.

| run | correct ones held | mistakes missed | text, median / slowest |
|---|---|---|---|
| 1, both sets | 7 of 40 | 0 of 20 | 3.5 s / 8.8 s |
| 2, old set | 1 of 20 | 0 of 10 | 3.7 s / 11.4 s |
| 2, new set, cut off | 4 of 12 | none reached | 3.5 s / 7.6 s |
| fresh set, run once, nothing tuned against it | 4 of 20 | 0 of 10 | 3.9 s / 5.1 s |

- The old set was used while building. The new one and the fresh one were not.
- In a later round half the messages could not have their words compared, and 1 of 9 planted mistakes got through ("lock" became "open"). Since then a message whose words nobody could compare is held.
- The 4 wrong holds of the fresh set: "don't leave" and "don't feed" read with other verbs, Yusuf as Youssef, and "in March" read as 1 March on one side only.

The output of the fresh set is in `testdata/fresh-run.txt`. The replies of runs 1 and 2 are saved. `npm run replay` puts them through today's rules without calling a model:

| | |
|---|---|
| planted mistakes caught | 30 of 30: 20 by code alone, 10 with the word comparison |
| wrongly held then, passing now | 11 of 12. "I'm proud of you" is still held |
| passed then, still passing | 56 of 56 |

## Group messages, read one by one

Three sets of 10 messages, each to six languages. Every set was committed before it was sent. No mistakes were planted: any wrong delivery is a real one.

| set | delivered | of those, wrong | held, all of them correct | text, median / slowest |
|---|---|---|---|---|
| A, and then the rules were changed | 54 of 60 | **1** | 6 | 8.2 s / 18.5 s |
| B, run once | 48 of 60 | **6** | 12 | 8.2 s / 39.4 s |
| C, run once, after the changes below | 54 of 60 | **2** | 6 | 8.2 s / 12.9 s |

- A's and B's wrong ones were first counted as passes. Reading them showed "half past five", for a night shift, sent as 17:30 or as "tomorrow night's shift", and "at 3" sent as 15:00. Both readers had made the same guess.
- So code now looks for an added am or pm, and the sender is asked "Morning or afternoon?". Set C had two such messages and none was guessed.
- C's wrong ones: "late crew" as "the team that arrives late" in Spanish, and "indoor painting" as art in Chinese. The check passed both. They are not fixed.

The files are `testdata/group-messages-*.json` and `testdata/group-run-*.json`.

## French, German, Portuguese and Japanese

Ten new messages, each sent once to each language on 25 December, six at a time. They were committed before any was sent, and no rule was changed afterwards. No mistakes were planted, so this does not show how many mistakes are caught in these four.

| | arrived | of those, wrong | held | of those, correct translations | text, median / slowest |
|---|---|---|---|---|---|
| French | 8 of 10 | 0 | 2 | 1 | 5.9 s / 8.1 s |
| German | 9 of 10 | 0 | 1 | 1 | 5.4 s / 8.0 s |
| Portuguese | 9 of 10 | 0 | 1 | 1 | 5.3 s / 13.1 s |
| Japanese | 8 of 10 | 0 | 2 | 2 | 5.4 s / 11.5 s |
| **all** | **34 of 40** | **0** | **6** | **5** | **5.4 s / 13.1 s** |

- **Held in all four, though every translation was right:** "Thomas can't drive you tomorrow, but Clara can." The readers did not agree on whether Thomas counts as a name that was denied.
- **Held, though right:** "Reply only with yes. Did you turn off the oven?" in Japanese. It was read back as "yes or no.", and the sentence counter takes "no." for the short form of "number".
- **Rightly held:** "Take one pill at 7 am and one at 9 pm" in French, which came out as "à 7 et un à 9".
- Correct but stiff: "3:15 pm" was left as it is in German and Portuguese.

The files are `testdata/new-languages-messages.json` and `testdata/new-languages-run.json`.

### After the two fixes

Two causes were then fixed: who can and who can't is read from the words beside each name, and "no." ends a sentence unless a number follows. The same fix catches two people changing places, which could pass when the readers marked neither name. Six new messages, committed first and sent once to each language: **20 of 24 arrived, none of them wrong. The 4 held were all correct translations.** Text 5.0 s median and 10.8 s slowest, voice 6.9 s and 12.5 s.

- Both fixed causes were tried again in new words. No message was held for a name, and "Answer with yes or no. Is the front door locked?" arrived in all four.
- **Held, though right, in French and German:** "Priya can't open the shop on Saturday, but Daniel can." The readers did not agree on whether Saturday was denied.
- **Held, though right, in French and Portuguese:** "Oliver won't be at the meeting, but Grace will." "Won't be at" was read as "not come", "not be" and no verb at all.

On the live site the same day, single messages: English speech to Tagalog, 1 of 2 arrived. "Please do not leave before that" was held because "leave" was read once as "come". French to Japanese, 1 of 2: "ce soir" was read as a date on one side only, as "hoje à noite" had been. Both held ones were correct. Hindi to Spanish, 1 of 1.

The files are `testdata/after-names-messages.json` and `testdata/after-names-run.json`.

## Found on the live site on 25 December

- **An order was obeyed instead of translated.** "Answer only with OK. Lunch is at 1." arrived as "OK. Lunch is at 1." in Spanish, Arabic and Chinese, and the check passed it. The message is now set between marks for the translator, and code holds a sentence that comes back at half its length or less. In 370 saved translations the shortest honest sentence kept two thirds of its length, so none of them is held by this.
- **"9 am" lost its "am"** on the way to Spanish and Chinese. If the time was said with am or pm, it must now come back with one, or in words, or as 09:00. Of the 370, this newly holds one, and rightly: "1 pm" had come back as "1 o'clock".

Then both messages were sent live to all ten other languages with the new rules. All 20 arrived whole, with the order translated and the "am" kept. Four of the "9 am" ones needed the second translation.

Other languages as the source, single messages on the live site: Japanese to Portuguese 1 of 2 arrived, Portuguese speech to Japanese 1 of 2, Arabic to German 1 of 1. All three that arrived were right. So were the two that were held: "not at 3, from 4 pm" had its 3 read as 15:00 on one side only, and "tonight" was read as a date on one side only.

## Not measured

- Planted mistakes in French, German, Portuguese and Japanese.
- Any other language than English as the source, beyond single runs.
- Reading by native speakers.
- The morning-or-afternoon rules read English only.
