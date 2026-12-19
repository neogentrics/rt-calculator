# Design note: how RT Calculator is built

Written 1 December 2026 by the Dev Department, with the [roadmap](../ROADMAP.md). For each main choice: the options, what each costs, and the pick with its reason. The owner accepted all the picks on 7 December 2026 ([decisions](decisions.md)) and said to start building. Licence facts were read from the package registries on 1 December 2026 (npm's and PyPI's own licence fields) and are marked **check** where step zero must confirm them from the real files shipped. This is not legal advice.

## The rule that shapes everything: it sends nothing

A calculator is trusted with real numbers: a salary, a loan, a tax figure. So the app is built so that **it cannot send them anywhere**, and a test proves it.

- The window loads only its own files. The app refuses every web request (`src/main/main.js`), the page's own policy says "connect nowhere" (`default-src 'none'`), and `test/private.test.cjs` fails if the code gains a way out (`fetch`, a socket, a web address in a page).
- No account, no analytics, no crash reporter, no "improve the product" switch. Not even a default-off one.
- The two exceptions are written down before they exist and neither happens until the person says yes: **currency rates** (v1.6, decision 4) and **checking for a new version** (decision 7: it asks the first time and can be switched off). For each, the app may reach one named address, asks for nothing but the rate list or the version number, and says so on the privacy page. The version check is built: `src/main/update-check.js` is the one file allowed to use the network, it asks `api.github.com` for the list of this app's releases with two headers (a plain User-Agent and Accept) and nothing else, and it uses Node's own https so the lock in `main.js` (every web request cancelled, no name resolves) stays whole. `test/private.test.cjs` allows that file and no other, and fails if it gains a second address, a cookie or login, or an `autoUpdater`; `test/update-check.test.cjs` and `test/update.e2e.cjs` check what is sent and that nothing is sent before the person says yes. The answer is kept in `settings.json` as `updateCheck` and is not in the exported settings file, so a file from someone else cannot switch it on. Currency rates will take the same route.
- What is kept on the computer: history, settings, saved scenarios. All in one folder, with a button to clear each and a switch to keep none.

## 1. What the app is written in

| Option | For | Against |
|---|---|---|
| **Electron with plain JavaScript, like the other suite apps** (pick) | The shared themes (`recon-theme`) are CSS and load as they are, with the same sync-script-and-lock method as RT Audio Studio, so the skeleton already works with v0.4.0. Maths in JavaScript is well served by free libraries (section 2). One stack to learn, and the same CI, installers and updater as the suite. A phone version can share the web code (the Reader's phone plan uses Capacitor). | Electron's installer is large (around 100 MB or more; **check** with step zero's installer test). Not the stack of RT Media Player. |
| C# with Avalonia, like RT Media Player | The owner knows C#. Small and fast to start. | The themes are CSS, so a converter would be needed (the Media Player plan already asks the theme session for a `tokens.json` for this). The .NET maths libraries are weaker (nothing close to SymPy that is permissively licensed, as far as we found: **check**). Step-by-step displays are typeset maths, which the web does well. |
| A web page only (a PWA) | Nothing to install, a phone for free. | The "nothing leaves the computer" promise is harder to prove and sell in a browser tab; it would not be a desktop app. |
| Python (SymPy directly) with a desktop toolkit | SymPy with no bridge. | A new stack for the suite, and the packaged Python adds the same weight as Pyodide. |

**Pick: Electron.** The Media Player chose C# for what it does (video and discs). A calculator has no such need, and every shared thing the suite already has works in Electron without translation.

**Skeleton here:** Electron 45 and Node 22, as RT Audio Studio does. No framework yet (plain files), which is what the other apps do. The skeleton shows a themed window with the picker drawn from `themes.json`, and its tests run on all three systems.

## 2. The maths engine

A calculator needs three different engines, and they should not be mixed up:

1. **Exact everyday arithmetic** (v1.0 and on): decimal and fraction numbers, so 0.1 + 0.2 is 0.3 and 1 ÷ 3 is a fraction until you ask for digits. A plain float cannot do this.
2. **Scientific and units** (v1.1): a parser for typed expressions, functions, constants and units.
3. **Algebra and calculus with steps** (v1.4 and v1.5): a real symbolic engine. Only this one is heavy.

### What was checked (licences read from the registries, 1 December 2026)

| Library | What for | Licence | Version seen | Verdict |
|---|---|---|---|---|
| decimal.js | Exact decimals, many digits | MIT | 10.6.0 | **Use** (engine 1) |
| fraction.js | Exact fractions | MIT | 5.3.4 | **Use** (engine 1) |
| Math.js | Expression parser, functions, units, matrices, big numbers | Apache-2.0 | 15.3.0 | **Use** (engine 2). Apache-2.0 needs the notice and its NOTICE text kept in the app. |
| KaTeX | Typeset maths on screen (steps, answers) | MIT | 0.19.1 | **Use** from v1.4 |
| function-plot | Graphs | MIT | 1.26.0 | Candidate for v1.3; a small plotter we write is the other choice (decide in v1.3) |
| MathLive | A maths input box | MIT | 0.111.4 | Candidate for v1.4 |
| **SymPy** | Full symbolic maths | BSD (PyPI 1.14.0) | 1.14.0 | **Lead candidate** (engine 3) |
| mpmath (SymPy needs it) | Precise numbers | PyPI shows no licence text for it | 1.4.1 | **Check** from the files (as we understand it, BSD) |
| Pyodide | Runs Python, SymPy included, inside the app, offline, in a background thread | MPL-2.0 | 314.0.8 (npm) | Needed if SymPy is used. MPL-2.0 applies to its own files only: ship them unmodified and say so. **Check** |
| Nerdamer | Symbolic maths in JavaScript | Apache-2.0 | 2.1.0 | Fallback for engine 3: lighter, less complete |
| Algebrite | Symbolic maths in JavaScript | MIT | 1.4.0 | Second fallback; **check** that it is still kept up |
| Compute Engine (Cortex JS) | Maths expressions and simplifying | MIT | 0.208.0 | Considered; not a full equation solver as far as we know. **Check** |

### What to avoid, and why

Several of the best-known maths engines are **GPL or similar** and cannot go inside a proprietary app: **Maxima** (GPL), **Giac/Xcas** (GPL), **SageMath** (GPL), **Mathics** (GPL), **PARI/GP** (GPL) and **GNU Octave** (GPL), as we understand it. **GeoGebra** is free for non-commercial use only, and **Desmos** and **Wolfram Alpha** are online services (they would break the "sends nothing" rule). The rule from the owner's other apps stands: **no GPL or AGPL code in the app**. Every added library gets its licence read from the package and recorded in `THIRD_PARTY_NOTICES.md` before it is merged (CONTRIBUTING already says this).

### The pick

- **v1.0–v1.3: no symbolic engine at all.** decimal.js, fraction.js and Math.js are enough, and the installer stays small.
- **v1.4–v1.5: SymPy through Pyodide, loaded only when the person opens the algebra screen**, in a background thread so the keypad never freezes. It is the most complete permissively licensed engine, and SymPy is also what we compare our own answers against in the tests.
- **Step zero decides, with numbers.** If SymPy-in-Pyodide adds too much weight or starts too slowly, Nerdamer is the fallback, and its gaps are filled with our own rules. The roadmap and the decisions say "SymPy (lead)" for that reason; nothing is locked.

### The honest part about steps

None of these engines writes the working. SymPy gives answers; it gives integral steps for some integrals through its own step tool (as we understand it: **check**), and nothing for the rest. "Show the work" is therefore **a list of rules that we write**, one per kind of step ("subtract the same number from both sides", "apply the product rule"). It is the largest piece of work in the plan, which is why it comes after numbers, units, money and graphs, and why the roadmap limits it to named problem kinds first. Two rules keep it honest:

1. **A step is a rule with a name.** If we can't name the rule, there is no step. The app then says "here is the answer; I can't show steps for this", and does not make steps up.
2. **The answer is checked a second way** (put the answer back into the problem, or compare the engine's answer with the number the exact-arithmetic engine gives). If the two disagree, the app shows neither as final.

## 3. Being right

A calculator that is sometimes wrong is worse than none. So:

- **A table of known answers**, five hundred sums at first, grows with every bug. Checked on all three systems in CI. The table is made and checked with SymPy on the developer's computer; SymPy does not ship in it.
- **The screen says what the number is.** Degrees or radians always shown. Rounding to the cent says which rule it used. A repeating decimal is shown as repeating when it is.
- **Copy gives what was shown**, to the last digit, as text.
- **A wrong answer is a bug**, with a normal issue form, not a security report. Each fixed one adds a row to the table.

## 4. The shared look

Taken from `neogentrics/recon-theme` at **v0.5.0** (26 themes, four finishes: Solid, Metallic, Glass and Crystal) with the suite's method, so nothing is copied by hand:

- `node scripts/theme-sync.mjs v0.5.0` copies the files into `src/renderer/shared/theme/` and writes `theme.lock` (the tag, the commit and a hash of every file). `scripts/shared-sync.mjs` is the same code RT Audio Studio and the Reader use, with their recon-core settings removed.
- `test/theme.test.cjs` recomputes the hashes offline and fails if a copied file was edited, removed or added to. Fix a look in recon-theme, tag it, and run the sync again.
- **The picker is drawn from `themes.json`; no theme id is written in the app** (a test fails if one is). *Auto* is the app's own first choice and follows the system (a light or a dark theme from the list). The Solid, Metallic, Glass and Crystal finishes are a second choice; High Contrast takes no finish.
- **The saved-name move runs once, with a marker** (`themeNamesMoved: 4`), as `docs/adopting.md` in recon-theme asks. A new app has nothing to move, but it saves the marker on first start, so a later release never switches a person back.
- **Contrast with margin.** Step zero brings in recon-theme's contrast tests for this app's own screens and wants **4.7:1 or more**, on Windows, Mac and Linux (`LOOKS_MARGIN=0.2`), over every theme and look. Anything unreadable is reported to the theme repo; the copy is never edited here.
- Text on a button uses `var(--on-accent)`, never white.
- **Brand:** dusk and night, one light source (a lamp at the keys, a lit display), no people and no occult or alchemy symbols. The icon in `build/icon.svg` is the owner's pick of 7 December 2026: keys, a graph on the screen, and the lit equals key.

## 5. Where things are kept

A settings file and a history file in the app's own user folder (`settings.json` and `history.json`, from 0.1.0-alpha.1), so they can be exported later. A third, `window.json`, keeps where the window was; it belongs to this computer and is not part of the settings. Memory is not saved. Nothing is encrypted at first: a tax scenario is private, but it sits in the same place as the person's other files on their own computer. Whether saved scenarios need a lock is a question for v1.7. The suite's other apps' notes on keeping private data (RT Author Desk's design for a private vault) are the thing to read first.

## 6. Tax estimates: how to stay honest

- **It is an estimate.** The screen says so, shows the tax year, and shows how every figure was made, so it can be compared with a return. It does not file, does not fill in a form and does not give advice.
- **Not the IRS.** The app does not use the IRS's name as its own, its logo or a look that imitates its pages. It may say "figures from IRS publications for tax year N".
- **The figures are data we own**, one file per tax year, with the year, the source and the date it was read. A year's file is not changed after the year ends. Published IRS tables are US government works, which are generally not covered by copyright (17 U.S.C. § 105); **check** this and the terms for the exact source in step zero.
- **One scope at first** (US federal income tax, and the quarterly estimate for self-employed people), because a wrong number in a tax estimate is worse than no feature. Other countries only when the owner names one.
- **The yearly update is a task on the calendar**, not a surprise: each new year's figures are checked against the source by hand and by a test table.

## 7. Platforms

Windows first, then Mac and Linux, with the same automated tests on all three from the first commit (the CI file). The alpha is for Windows (decision 6). A phone version waits for the Reader's phone plan to settle how a phone app is built, because a calculator can share the same web code and has no files to sync, making it the easiest of the suite to port (the roadmap's "Later").

## 8. What the skeleton is, and is not

It **is**: the repository, the policy files, the theme taken in at v0.4.0 with its lock and drift test, a window that draws the shared look and refuses the internet, and CI on three systems that runs the tests and starts the app. It is **not** a calculator: it has no keys, no sums, no history and no installer.

## 9. Step zero: results

### Is the arithmetic exact (7 December 2026)

**Yes.** Every number is held as a fraction of two whole numbers of any size (fraction.js on JavaScript's BigInt), so nothing is rounded until it is shown. `test/sums.tsv` has 500 sums whose answers were worked out with SymPy 1.14 by `scripts/make-sums.py` (decimals, long division, repeating decimals, numbers of 40 digits, numbers with 25 zeros after the point, brackets, percent, long chains). `test/engine.test.cjs` asks for the same exact fraction and the same shown digits for all 500, and CI runs it on all three systems. `npm run sums:check` (needs SymPy) says whether the table is still what SymPy gives.

- **decimal.js is not in the alpha.** + − × ÷ and percent on typed decimals can only give fractions, so fraction.js alone is exact. decimal.js is looked at again with roots and logs in v1.1.
- **Showing a number:** a decimal that ends is shown in full (up to 200 places). One that never ends is rounded half away from zero to the digits chosen, marked ≈, with the exact fraction and the repeating block beside it. Below 1, the digits are counted from the first one that isn't zero, so a tiny answer never shows as 0.
- **Percent:** 200 + 10% is 220, as desk and phone calculators do it; 12.5% of 80 is 10; 10% alone is 0.1. The rules are at the top of `src/renderer/engine.js`.
- **Not guessed:** 6 ÷ 2(1 + 2) is read two ways, so the app asks for a × or brackets. 1,5 is refused: commas only group thousands until v1.0 brings the decimal comma.

### The shared look in a calculator (7 December 2026)

**It works with the margin.** `npm run test:looks` opens the app and measures its own screens (toolbar, display, keypad, history, help, an error, a narrow window, buttons under the pointer) in all 26 themes, in Solid, Metallic and Glass (High Contrast stays flat): every text is 4.7:1 or more, large text included. The measuring is recon-theme's `test/looks/looks.e2e.cjs` at v0.4.0, with the app's screens in place of the reference page. It also checks that every control has a name. Nothing needed reporting to recon-theme. What did need changing here, and should be kept:

- History and Help sit beside the title: at the bright right end of the toolbar their finished buttons fell to 4.37:1 (Sepia and Red, Metallic).
- Clear history is a standard button again (from recon-theme 0.5.0 on, which gives every button a colour that stands apart; before that, a finished button there fell to 4.54:1 on Blue, Glass).
- With recon-theme 0.5.0 the keys are coloured, and in Glass they show through a dialog: a dialog keeps more of its own colour there (`--g-pane`, in `style.css`), or the small notes at the end of Help fell under 4.7:1 on six themes. To be told to the theme repo.
- In a narrow window the history takes the keypad's place instead of lying over it, since Glass is see-through.

### The alpha, and sending nothing

On Linux, the packaged app was started under `strace`: no data is written to any internet socket. Chromium does one thing of its own: it connects a UDP socket towards a public IPv6 address (2001:4860:4860::8888) to ask the system whether IPv6 has a route, and closes it without sending. No packet leaves the computer. This has not been traced on Windows.

Besides refusing every web request, the app now tells Chromium to resolve no names, turns the spell checker off (it would download dictionaries), refuses every permission and has no menu links. `test/app.e2e.cjs` starts a server on the computer and checks that neither the page nor the app can reach it.

The other three step-zero tasks (the algebra engine, writing steps, the tax and currency sources) are not done. They decide v1.4 and later, not the alpha.

