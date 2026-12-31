# Theory

A trainer for the Greek driving theory test, category B. It covers all 825 official questions, in English and Greek, and explains every answer. The whole app is one night drive along a coast road, rendered live in 3D.

**Live:** https://optickbl.github.io/theory/. In Safari, tap Share, then Add to Home Screen.

## What it does

- **Today** works out a daily plan up to the test date: how many new questions, how many to review, and how long that takes. New questions stop four days before the test, and the last days are for review and mock exams. The motorway sign counts down to the date, and the sky gets lighter as the likely score goes up. At 29 of 30 the sun is up.
- **A reason for every option.** The right answer says why it's right. Each wrong one says why it's wrong. Below them is a short memory line, and a note when the official English is misleading or the law has changed since the question was written.
- **Real signs.** Signs stand at the roadside, lit by the headlights, and can be spun with a finger. Questions without a picture get a small animation on a lamp board.
- **Junctions that play out.** After a who-goes-first question, the vehicles from the official drawing drive through in the right order.
- **Learn** has 84 short lessons in 18 chapters, each with the rule, its pictures and its questions. Eleven of them have something to try, such as braking from any speed, a reaction test, or dipped and full beam.
- **Exam** is a mock test in the real format (30 questions, one from each of the 30 groups, 35 minutes, one mistake allowed), plus a likely score. The 30 lamps in the tunnel are the 30 groups, from red to green.
- **Look up** searches every question, and has all the signs, the numbers to know and plain words for the odd exam English.
- Two short drills: look-alike signs and numbers.
- Works offline after the first visit. Progress stays on the phone and can be copied out from Settings. The 3D scene, motion and sound can each be turned off there.

## How it decides what to ask

`engine.js` has no interface code in it. A question answered right comes back after 3 days, then 5 to 6, then longer. A wrong or guessed one comes back the next day. Intervals are cut so that shaky questions get a last look in the final three days. "Locked in" means right on two different days.

The likely score is the average chance of a right answer in each of the 30 groups, added up. Those chances start from an assumption and adjust to the real results as they come in. It's an estimate, not a promise.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | The app. Plain HTML, CSS and JavaScript, no build step |
| `engine.js` | Review schedule, daily plan, score forecast |
| `world.js`, `shaders.js` | The 3D scene, written directly in WebGL2 without a library |
| `rigs.js` | Junctions that play out and the things to try inside lessons |
| `leds.js`, `sound.js` | The lamp board animations and the sounds, both made on the fly |
| `data/bank.json` | The official questions and answers, English and Greek |
| `data/learn.json` | Reasons, memory lines, lessons, numbers, exam words, look-alike sets |
| `data/*.bin`, `data/*.webp`, `data/cuts.json` | The car, the vehicles, the stars over Athens, trees, and the outlines of the signs |
| `img/` | The official photos and drawings, sharpened. Twelve that were too small to read were redrawn |
| `signs/` | The official signs, cut out of their background |
| `sw.js` | Offline support. Raise `VER` here and in `app.js` and `index.html` with every release |

## Sources

Questions, answers and pictures come from the TestDrive question bank of the Greek Ministry of Transport. Some rules have changed since it was written. The best-known one is the town limit, 30 km/h by law since January 2026 but still 50 in the test. The official answer always counts as the right one here, with a note about the current law.

The reasons, memory lines and lessons were written for this app. They are not official, and this is not the live exam system.

The car, the vehicles and the landscape were modelled for this app. Font: Roboto Flex, under the SIL Open Font License (see `fonts/`).
