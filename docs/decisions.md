# The owner's decisions

The questions the plan needed answered before building starts, in plain words. Each has six choices: four real ones (A to D), **E** for "something else, and I'll say what" and **F** for "none of these / leave it for now". The recommended choice is first and marked. The reasons are in the [design note](design-note.md). **The owner answered on 7 December 2026: he accepted the recommended choice (A) on all eight**, changed the icon part of question 8, and said to start building. No release, tag or publishing without his yes.

## 1. What is the app built with?

**Answered 7 December 2026: A.** Electron and plain JavaScript, like the suite apps.

- **A. Electron and plain JavaScript, like Reader, Story Tracker, Author Desk, Press and Audio Studio. (Recommended)** The shared looks work as they are, the same installers and tests, and phone later by sharing the code. Cost: a big installer, and a different stack from Media Player.
- **B. C# and Avalonia, like RT Media Player.** The language you know. Cost: the shared looks need a converter, and the best free algebra engine is not C#.
- **C. A web page only (works in a browser tab).** Nothing to install. Cost: harder to prove nothing is sent, and it isn't a desktop app.
- **D. Python with a desktop window.** SymPy directly. Cost: a new stack, and the app carries Python anyway.
- **E. Something else.**
- **F. None: leave it until Media Player's stack is settled.**

## 2. What comes first after the plain calculator?

**Answered 7 December 2026: A.** The roadmap's order stays.

The roadmap order is: plain, scientific and units, money, graphs, steps, currency, tax.

- **A. Keep that order. (Recommended)** The numbers come first and are small; the hard parts (steps, tax) come last, when the base is solid.
- **B. Steps earlier**, straight after scientific. It is what makes this more than a calculator, but it is the biggest and riskiest piece.
- **C. Tax earlier**, after money, because it is useful to you as an author paying quarterly tax.
- **D. Graphs last**, after steps and tax.
- **E. Another order you prefer.**
- **F. None: ask me again when the alpha is done.**

## 3. The algebra engine for "show the work"

**Answered 7 December 2026: A.** SymPy in Pyodide, confirmed or replaced by step zero's measurements.

- **A. SymPy in Pyodide, decided by step zero's measurements. (Recommended)** The most complete free engine (BSD). Cost: it adds weight and a few seconds on the first algebra problem, and we still write the steps ourselves.
- **B. Nerdamer (Apache-2.0).** Lighter and faster to start, less complete. We'd fill the gaps with our own rules.
- **C. Write our own small engine for the school-level problems only.** No library, full control, and no limits from anyone's licence. Cost: a lot of work and fewer problem kinds.
- **D. Skip "show the work" and ship the answer only.** A much smaller app, and a different product.
- **E. Something else.**
- **F. None: decide after step zero.**

No GPL or AGPL engine is on the list (Maxima, Giac, SageMath and others): a GPL engine can't go inside a proprietary app.

## 4. Currency rates: the one online feature

**Answered 7 December 2026: A.** Currency rates are off until turned on; one named address, rates only.

- **A. Off until you turn it on; one named address, rates only, shown with their date. (Recommended)** The app stays private by default and still converts when you want it to. The source (for example the European Central Bank's free daily rates, or a service built on them) is chosen in v1.6 after a licence check.
- **B. Never online: you type the rate yourself, and the app shows an old sample list clearly marked out of date.** Fully private; less useful.
- **C. On from the start.** More convenient. Breaks the promise that nothing is ever sent without you turning something on.
- **D. Leave currency out of the app.** Unit conversion stays; money conversion goes.
- **E. Something else.**
- **F. None: decide at v1.6.**

## 5. Tax estimates: how far

**Answered 7 December 2026: A.** US federal income tax for one year, plus the quarterly payment for self-employed people.

- **A. US federal income tax for one year, plus the quarterly payment for self-employed people. (Recommended)** One clear scope, matches an author's needs, and each year is a data file.
- **B. Add US state income tax** for the states you name. Useful, and each state is more yearly data to keep right.
- **C. Only a paycheck and quarterly estimator, not a full return estimate.** Smaller and safer.
- **D. Another country first (tell me which).** Needs a checked source for that country's tables.
- **E. Something else.**
- **F. None: leave tax out for now.**

## 6. Which systems does the alpha run on?

**Answered 7 December 2026: A.** The alpha is for Windows; the automated tests run on all three systems.

- **A. Windows only for the alpha, built and tested by the automated tests on all three; Mac and Linux fully supported from 1.0. (Recommended)** The same as Media Player's choice. You test on the machine you have.
- **B. All three from the first alpha.** Needs a Mac and a Linux machine to hand around.
- **C. Windows and Linux (with the Linux box you have), Mac at 1.0.**
- **D. Windows only at 1.0, others later.** Breaks the suite's promise.
- **E. Something else.**
- **F. None: ask me when we get there.**

## 7. Does the app check for new versions?

**Answered 7 December 2026: A.** The app checks for new versions, asks the first time, and can be switched off.

**Extended 22 December 2026 (owner's rule: every app updates exactly like RT Markdown Reader):** from 1.1.1 an installed Windows app and a Linux AppImage also download the update and offer Restart to update; the portable file, `.deb` and Mac app are still only told. The first-time question, the switch and what is sent are unchanged: it stays off until the person says yes, and the one request that matters (the list of versions) carries nothing about them. What the app may reach is GitHub's own hosts, for the updater only, never for a page.

Every suite app so far looks for updates on GitHub, which is a trip over the internet. This app's promise is that it sends nothing.

- **A. It checks for a new version, with a switch that turns it off, and asks you the first time. (Recommended)** It sends only the request for the version number. Like the other apps.
- **B. It never goes online for updates: you download a new version from the releases page yourself.** Keeps the promise exactly; fewer people will update.
- **C. It checks quietly, with no ask.** Easiest, and no longer private by default.
- **D. A button, "Check for updates", that does nothing until you press it.** A middle road.
- **E. Something else.**
- **F. None: decide at 1.0.**

## 8. The icon and banner

**Answered 7 December 2026: A.** Changed by the owner: **the app gets its icon now**, not at the alpha. He is shown options before one is final. **Picked the same day:** a blend of the options, calculator keys with a graph on the screen (`build/icon.svg`).

The icon in the repository is a placeholder I drew: a calculator body at dusk, lit by one lamp, no people and no symbols. The brand look is dusk or night with one light source.

- **A. Keep the placeholder until the alpha, then redraw it with the process you use for the other apps' art. (Recommended)** The alpha doesn't need a final icon.
- **B. Make it now**, with that same process, so the repository looks finished.
- **C. Keep the placeholder as the final icon.** I'd make it cleaner first.
- **D. Take the look from RT Media Player's or Browser's icon** so the RT Essentials apps match as a set.
- **E. Something else.**
- **F. None: decide later.**
