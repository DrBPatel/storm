# Pathways

A working prototype of a branching video education platform. One player runs every module. The audience (parent, GP, trainee or student) is configuration.

**All clinical content is DRAFT. Do not use it for care.**

## Run it

Needs Node 22 or later.

```sh
cd pathways
npm install
npm run dev        # open the address it prints
```

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests: engine, checks, status rules, demo content |
| `npm run e2e` | Plays every demo on a 375 × 667 screen, uses the wizard and editor, checks accessibility. Run `npx playwright install chromium` once first |
| `npm run build` | Type check and production build, into `dist/` |
| `npm run preview` | Serve the build |

`dist/` is a static site with relative paths, so any web host can serve it.

To try it on your phone, run `npm run dev -- --host` and open the network address on the same Wi-Fi.

## What's in it

- **Modules**: umbilical hernia and antenatal hydronephrosis, each with a parent and a GP version.
- **Create > Start the wizard**: audience, goal, outcomes, branches, scripts, then a playable draft.
- **Create > Edit a module**: the node map, forms, preview, checks, import and export.
- **Create > Take the short course**: how to make a module, built as a module.

## Make and share a module

1. Use the wizard, then finish it in the editor. It saves in your browser as you go.
2. Clear the Checks tab, have a clinician mark it as reviewed, then publish.
3. **Export JSON** to share or back it up. Clearing browser data deletes your modules.

An imported file always arrives as a draft, because a file can claim any status. To ship a module to everyone, put its exported JSON in `src/content/` and rebuild. Files there keep their review status.

## Add a video

Put the file in `public/videos/` and enter `videos/name.mp4` as the video link, or use a direct `https://` link. Paste WebVTT captions into the Captions box. YouTube and Vimeo page links don't work.

## Status rules

| To reach | Must have |
| --- | --- |
| Clinician reviewed | No dead ends or unreachable nodes, no `[CLINICIAN TO COMPLETE]` gaps, every figure with a source and review date, no figures loose in text, balanced options, urgent-care advice (parents), a named reviewer |
| Published | All of that, plus a video and captions for every video node |

Changing the content of a reviewed or published module returns it to draft. Moving nodes on the map doesn't.

## Code map

```
src/engine/    Pure logic, no UI. types, audiences (config), engine, validate, lifecycle, io
src/content/   Built-in modules as JSON
src/ui/        Player, library, risk-benefit table, outcomes
src/editor/    Node editor, forms, wizard (loaded only when needed)
```

To add an audience, add an entry to `src/engine/audiences.ts` and its id to `AudienceId`.

Assumptions and open clinical questions are in [DECISIONS.md](DECISIONS.md).
