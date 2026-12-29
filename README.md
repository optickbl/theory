# Theory

A trainer for the Greek driving theory test, category B. It covers all 825 official questions, in English and Greek, and explains every answer.

**Live:** https://optickbl.github.io/theory/. In Safari, tap Share, then Add to Home Screen.

## What it does

- **Today** works out a daily plan up to the test date: how many new questions, how many to review, and how long that takes. New questions stop four days before the test, and the last days are for review and mock exams.
- **A reason for every option.** The right answer says why it's right. Each wrong one says why it's wrong. Below them is a short memory line, and a note when the official English is misleading or the law has changed since the question was written.
- **Learn** has 84 short lessons in 18 chapters, each with the rule, its pictures and its questions.
- **Exam** is a mock test in the real format (30 questions, one from each of the 30 groups, 35 minutes, one mistake allowed), plus a likely score and a map of the 30 groups from shaky to solid.
- **Look up** searches every question, and has all the signs, the numbers to know and plain words for the odd exam English.
- Two short drills: look-alike signs and numbers.
- Works offline after the first visit. Progress stays on the phone and can be copied out from Settings.

## How it decides what to ask

`engine.js` has no interface code in it. A question answered right comes back after 3 days, then 5 to 6, then longer. A wrong or guessed one comes back the next day. Intervals are cut so that shaky questions get a last look in the final three days. "Locked in" means right on two different days.

The likely score is the average chance of a right answer in each of the 30 groups, added up. Those chances start from an assumption and adjust to the real results as they come in. It's an estimate, not a promise.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | The app. Plain HTML, CSS and JavaScript, no build step |
| `engine.js` | Review schedule, daily plan, score forecast |
| `data/bank.json` | The official questions and answers, English and Greek |
| `data/learn.json` | Reasons, memory lines, lessons, numbers, exam words, look-alike sets |
| `img/` | The official pictures, sharpened. Twelve that were too small to read were redrawn |
| `sw.js` | Offline support. Raise `VER` here and in `app.js` and `index.html` with every release |

## Sources

Questions, answers and pictures come from the TestDrive question bank of the Greek Ministry of Transport. Some rules have changed since it was written. The best-known one is the town limit, 30 km/h by law since January 2026 but still 50 in the test. The official answer always counts as the right one here, with a note about the current law.

The reasons, memory lines and lessons were written for this app. They are not official, and this is not the live exam system.

Font: Sofia Sans, under the SIL Open Font License (see `fonts/`).
