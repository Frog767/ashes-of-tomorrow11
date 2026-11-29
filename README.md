# Ashes of Tomorrow — 2.0.0 Playtest

A choice-driven 2D browser survival prototype. No backend, external assets, paid service or npm packages required. This is the browser build, not a Godot project.

## Publish on GitHub Pages

1. Create a repository named `ashes-of-tomorrow` at https://github.com/new (public for free public Pages hosting).
2. Extract the release ZIP. Upload its **contents** to the repository root, including `index.html`, `style.css`, `game.js`, `tests.js`, `package.json`, `README.md` and `.github/workflows/tests.yml`. Commit them to `main`. Make sure `index.html` is at the root, not inside another folder. To include the hidden workflow folder, use Git or GitHub's create-file interface with the path `.github/workflows/tests.yml` if drag-and-drop misses it.
3. Repository Settings → Pages → Build and deployment → Source: Deploy from a branch → `main` → `/ (root)` → Save.
4. Open the Pages URL shown there when deployed. It normally looks like `https://YOUR-USERNAME.github.io/ashes-of-tomorrow/`.

Alternatively, open `index.html` locally after extraction. If your browser restricts local storage on file URLs, use Pages or run `python3 -m http.server 8000` from the extracted folder and open `http://localhost:8000`.

## Play and return a report

- Start on Day 1 for the outbreak. Day 62 is a separate testing checkpoint (not a simulated 61-day history).
- Make decisions using the three choices or the 1–3 keys. Autosave uses local browser storage; restarting replaces the current campaign.
- Click **PLAYTEST & REPORT** at the top. Click **RUN AUTOMATED TESTS**. These tests use independent seeded campaigns and do not mutate your campaign.
- Describe any odd behaviour or desired improvement in the feedback field. Click **DOWNLOAD PLAYTEST REPORT (.JSON)**. Attach that JSON in your ChatGPT conversation. It contains the build, browser user agent, full decision history for this build, current game state, captured errors and test results. No passwords or account tokens are needed. Review it before sharing if you typed personal information in feedback.
- Reports are diagnostic files, not importable saves. There is no remote telemetry, multiplayer or cloud save.

## Manual test checklist

1. Start Day 1, check household supplies, take the supplies, reload the page and continue. Check the inventory and elapsed time are retained.
2. Reach the rural cottage, search the shed twice and verify its original loot is not duplicated.
3. Visit the farm, collect dog food, return to the cottage, feed Ziggy then Bella. Check each portion is consumed and each dog's status updates independently.
4. Start Day 62 separately, try helping the injured traveller and then another campaign refusing help. Compare trust and consumed items. Restart overwrites the campaign: export each report first.
5. Try a disabled choice, and check that it does not advance the time. Open the report dialog, run the tests, and export a report. Verify your game is unchanged.

## Automated tests

Run `npm test` or `node tests.js` using Node.js (no npm install necessary). The same suite runs in the browser. GitHub Actions runs the suite on pushes and pull requests; use Actions → Survival engine tests → run → Artifacts → `ashes-engine-test-results` to retrieve the report. The included `test-results.json` is a snapshot of the release test run.

## Source map

- `index.html`: game and playtest interface.
- `style.css`: 2D visual layout and responsive styles.
- `game.js`: scene text, decision rules, deterministic seeded weather, separate inventories, health, dogs, trust, state transitions, saves, and reporting.
- `tests.js`: 16 regression tests, including 80 seeded random campaigns with up to 90 turns each.
- `.github/workflows/tests.yml`: GitHub Actions test workflow.

## Scope and release validation

38 story scenes, Day 1 and Day 62 checkpoints, finite scavenging caches, basic gate repair, persistent wound/bleeding mechanics, separate dog feeding, pack weights and branching dialogue. This release extends the earlier browser prototype, not the earlier Godot code. Full nutritional metabolism, a fully simulated open world, large bases, real-time combat, richer survivor communities, and 3D are not implemented. Survival mechanics are fictional gameplay abstractions, not medical or survival advice.

Node regression tests passed in the release environment. A Chromium UI test was attempted but browser navigation was blocked by the environment; browser interaction and real GitHub deployment must be checked by the player. GitHub Actions has not yet been run on a hosted repository.
