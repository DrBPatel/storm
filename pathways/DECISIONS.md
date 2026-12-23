# Decisions

## Clinical questions for A/Prof Patel

These block review. The app marks each one as a gap.

1. **No pain, older than 5 years.** Answered by A/Prof Patel, still DRAFT: repair if the family has concerns, after going through benefits and risks. Still a gap: the plan if they have no concerns, and referral urgency.
2. **Sore lumps.** Answered by A/Prof Patel, still DRAFT: stuck and sore, emergency department. Mild pain and it goes back in, surgical appointment. Severe pain, emergency department, because it could be something else that is serious. This narrows the original "tender" sign. A lump that won't go back in stays an emergency even if it isn't sore, as first supplied. Telling mild from severe, also answered: parents know their child. Severe pain, inconsolable despite the usual calming, or a worried parent means the emergency department. I treated these as any one, not all three, because that is the safer reading.
3. **Does "4 to 5 years" include a child aged 5 and 11 months?**
4. **Referral urgency and waiting times.** A/Prof Patel ruled a timeframe for the surgical appointment out of scope for parents. Instead, still DRAFT: GP, then GP urgent care clinic, then emergency department, and families can ring other surgeons. I added that emergency signs skip these steps, to match his emergency position. GP referral urgency is still a gap for every group except emergency, because the brief asked for it.
5. **Large defects and associated conditions.** Gaps, as instructed.
6. **Rare risks.** "X in 100" can't show 1 in 10,000. A value below 1 shows as "Fewer than 1 in 100". Is that enough for anaesthetic risk?
7. **Hydronephrosis emergency advice.** No position was supplied. I wrote general wording: "Contact your maternity unit or go to the emergency department. Don't wait for an appointment." It needs approval. Specific signs are gaps.
8. **Hydronephrosis content.** No position was supplied, so almost every clinical statement is a gap. Its GP quiz tests communication and handover only.
9. **Checklist items and suggested questions** ("What matters to you", "Questions for the surgeon") are my wording. Please check they are balanced.
10. **GP quiz cases for umbilical hernia** are my wording. The answers use only the supplied position.

## Comparison page: drafted by AI, not checked

A/Prof Patel asked for a draft. The network blocked every source site, so I worked from search extracts, not the papers. Each figure has its number and source filled in, but no review date, so parents can't see it. Open the source, confirm it, then enter the date.

| Figure | Draft | From | Watch for |
| --- | --- | --- | --- |
| Closing by age 5 | 89 in 100 (88.6%) | JAMA Pediatrics 2024 | Counts all babies. A 4-year-old who still has one has a lower chance. The AAP list says about 85% |
| Bowel trapped while waiting | Left empty | AAP Choosing Wisely | Published only as a range, 0.2% to 4.5%. The page can't show a range, and picking one end would mislead |
| Coming back within 3 years | Fewer than 1 in 100 (0.57%) | J Pediatr 2020, 9,809 children | The AAP list gives 0.27% to 2.44% |
| Problem after repair, over 4 | 3 in 100 (3.1%) | One hospital, 2018 | Small study. Healthy children with no symptoms |
| Problem after repair, under 4 | 12 in 100 (12.3%) | Same study | Same limits |

Not found in a source, so check these most carefully: "Bowel is much less likely to get trapped once the opening is closed", and the general wording on anaesthetic risk. Healthdirect is the source for "less likely after age 3".

## Safety

- **Parents choose topics. They never answer questions about symptoms.** Parent answers can't carry a score.
- **Typed notes are never stored**, only ticks, and only until the tab closes. A GP's reflection isn't stored either.
- **A figure without a number, source or review date is hidden**, not just blocked. An empty icon grid would read as "0 in 100".
- **Figures typed into ordinary text are flagged and block review**, for example "5%" or "one in five". The check matches common patterns and won't catch every phrasing.
- **Options must be equally complete.** If one has risks listed, so must the other.
- **"Review date" means the date the source was last checked.** It can't be in the future. Nothing expires yet.
- **Review is on trust.** There are no logins, so anyone can type a clinician's name. This needs real accounts before live use.
- **Imports always arrive as drafts.**
- **"Urgent care" only ever means a GP urgent care clinic.** Those clinics are a real service, so the red button and its page are called "Emergency signs". The JSON field is still `urgentCare`, so existing files keep working.
- **Emergency advice** is a button fixed to the top of every parent screen, on each parent module in the library, in the preview and on the printout.
- **No emergency phone number.** The country wasn't given.

## Product

- **Topic pages replaced the single path** in the hernia parent module, at A/Prof Patel's request. Each page has a video, a picture, text and links to go deeper. Every page under a topic returns to it by name.
- **The approved wording moved across unchanged.** "What usually happens" is now a gap on the overview. The surgery and recovery gaps were split across their own pages.
- **Interview questions, points to cover and picture ideas are AI-written** and need his edit. They appear on drafts as placeholders, never in a published module.
- **GP and student questions sit on the same filming list**, so one sitting covers all three. GP questions focus on referral. Those modules aren't rebuilt yet.
- **The three "no pain" age pages have no video of their own**, because the page above them covers timing. Add an interview question to any of them to put it on the filming list.
- **"Finish with what matters to you"**: the hernia path runs questions for the surgeon, then what matters, then the summary.
- **Two node types were added to the four requested**: Compare options (the risk-benefit node) and Checklist. Both work in any module.
- **Scores count the first answer** to a question and only questions the person saw. Going back undoes an answer, so scores are for learning, not assessment.
- **No pass marks.** Trainee gaps and student review topics are any topic with a lost point. A threshold would have been invented.
- **Unreachable nodes and dead ends block review.** Missing videos and captions block publishing only.
- **The wizard makes one question.** Add more in the editor.
- **The training course is a student module**, because mastery and topics to review suit it. Its umbrella example uses made-up numbers and says so.

## Translation

- **A line whose English has changed goes back to English** rather than show old advice.
- **Unchecked translations carry a warning**, in that language and in English. Published modules don't offer them.
- **Claude's drafts are rejected line by line** if a number or a clinician gap changed. That catches numbers, not meaning. A person still has to read it.
- **Checking is on trust**, like clinical review: anyone can type a name.
- **The parent's summary shows ticked items in English as well**, so the surgeon can read them.
- **Videos are translated by captions**, not dubbed. Draft banners for reviewed modules and the module library stay in English.

## Design

- **Brand blue and green are too light for text on white**, so text uses darker shades (`#00608a`, `#356a1b`). Buttons put dark text on brand blue.
- **Red is kept for emergencies and errors.**
- **Icon arrays use filled and outlined circles in one dark colour**, so they work in print and for colour-blind readers, and neither option looks better.
- **Fonts are bundled.** The app calls no outside service.

## Technical

- **It lives in `pathways/`** because this repository holds an unrelated Python project, which is unchanged.
- **React Flow (MIT) draws the map.** It loads only for authors. Every link can also be set from a form, without dragging.
- **Run from code, modules are saved in one browser.** As a hosted Claude page they are saved with the page and follow you between devices. If two people edit one module at once, the later save wins.
- **The hosted page can't print, or play video from other sites.** It saves a printable copy instead, and shows the script.
- **Video files aren't stored**, because local storage is too small. Use links.
