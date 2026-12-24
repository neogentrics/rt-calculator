---
title: RT Calculator Roadmap
subtitle: A private, offline calculator that can show its work
author: Recon Towers Dev Department
date: 2026-12-01
tags: [roadmap, planning]
---

# Roadmap

RT Calculator is a calculator for the desktop: plain sums, scientific sums, graphs, step-by-step algebra, unit and money conversion, loans, and tax estimates. It is one of the RT Essentials apps (RT Calculator, RT Photos, RT Media Player): it stands alone and has no job in the RT apps' writing and publishing workflow. **It works on your own computer and sends nothing anywhere.** The owner said to start building on 7 December 2026.

This plan was written on 1 December 2026. The reasons for the main choices are in the [design note](docs/design-note.md), and the owner's answers to the eight questions are in [decisions](docs/decisions.md). The first alpha was released as a test build on 7 December 2026. Everything after it is *Planned*.

> [!TIP]
> This file is written in Markdown, so it looks best opened in RT Markdown Reader.

**Legend:** 🙋 asked for by the owner · 🛡️ needs a legal or accuracy check first · Size: **S** ≈ a day, **M** ≈ a few days, **L** ≈ a week or more

**Version numbers:** as the owner set them out, the same as RT Media Player. **x.0.0** is an official version, **0.x.0** is a release of new and basic features, **0.0.x** is a patch. The first real release is **1.0.0**, the feature releases after it are 1.1.0, 1.2.0 … and a fix to any of them is 1.0.1, 1.1.1 and so on. Patches aren't planned ahead. The first test build is `0.1.0-alpha.1`. Below, "v1.1" is short for 1.1.0. A release is only a release once it has a tag and a page on GitHub's Releases list; until then it is *Planned* or *Built*. No release, tag or publishing without the owner's yes.

**The shape of the plan:** a plain calculator that is always right first, then the things that make it worth keeping open. Numbers come before algebra, and algebra before tax. If work stops after any release, what's there still works on its own.

**Every release must:** install on a clean computer with nothing else set up, keep your history when it updates, pass its automated tests on Windows, Mac and Linux, pass the contrast and button-name checks in every theme and every look, work from the keyboard alone, never send anything over the internet unless that release's own page says which feature does and the person turned it on, and ship with an up-to-date `THIRD_PARTY_NOTICES.md`.

**Update 1.1.1 (22 December 2026):** the shared updater from recon-core v0.7.0 (an installed copy updates itself, still opt-in) and recon-theme v0.7.0 (the shared picker, six typefaces and add-your-own font, looks behind every screen). Ready in the 1.1.1 pull request; see `docs/releases/v1.1.1.md`. Retiring the old Recon Calculator install through an update is a later, separate release.

**Renamed (owner's decision, 18 December 2026):** the app is RT Calculator, one of the RT Essentials apps. That rename is release **1.1.0**, so the releases planned below as v1.1 onward are each one minor number later than written here (scientific and units become 1.2, and so on). The tables are not renumbered yet.

**Release 1.2.0 (23 December 2026):** scientific mode, chosen from a list in the header; keys coloured by what they do; a Help Center; History that can be resized; the sum and memory kept on closing; recon-theme v0.7.2; a Fedora `.rpm` and an AppImage that needs no libfuse2. Unit conversions come later; see `docs/releases/v1.2.0.md`.

**Release 1.3.0 (23 December 2026):** unit conversion, typed or on a Units screen; a person's own named numbers; a What's new window after an update. That completes the *Scientific, and units* row; see `docs/releases/v1.3.0.md`. Money is next.

**Release 1.4.0 (23 December 2026):** the *Money* row: loans with a schedule and extra payments, savings, percent change, discount, tip, sales tax, splitting a bill, unit price, and the rounding rule; the shared What's new window; see `docs/releases/v1.4.0.md`. Graphs are next.

**Release 1.5.0 (23 December 2026):** the *Graphs* row: up to six formulas in x, move, zoom, fit and trace, zero crossings, high and low points, crossings, a description in words, and the picture copied or saved; see `docs/releases/v1.5.0.md`. The first step-by-step release is next.

**Release 1.6.0 (23 December 2026):** the *Steps, one* row: sums with working, long division, linear equations, quadratics three ways and pairs of equations, each answer checked a second way. The steps are the app's own named rules on exact fractions, with no algebra library; whether *Steps, two* needs one is still to be decided. See `docs/releases/v1.6.0.md`.

**Release 1.7.0 (23 December 2026):** the *Steps, two* row: simplify, expand, factor, derivatives, integrals and limits, again as the app's own rules with no algebra library. It covers the standard methods; a library such as SymPy could be added later for the integrals these rules can't reach. See `docs/releases/v1.7.0.md`.

**Release 1.8.0 (23 December 2026):** the *Currency rates* row: a Currency tool on the Money screen using the European Central Bank's daily euro reference rates, off until turned on, with the last list kept for offline use. See `docs/releases/v1.8.0.md`.

**Release 1.9.0 (23 December 2026):** the *Tax estimates* rows: federal income tax for tax year 2026, quarterly estimated tax, a paycheck check and saved figures. The figures are in `src/renderer/tax-2026.js` with their sources. The estimate has not yet been compared with a real return. See `docs/releases/v1.9.0.md`.

**Release 1.10.0 (23 December 2026):** two ideas from *Later*: **Programmer mode** (number bases and bit operations) and **Statistics** (a pasted list, or a line of best fit). See `docs/releases/v1.10.0.md`.

**Release 1.11.0 (23 December 2026):** **Dates** (the time between two dates, or a date before or after another) and Ctrl+1 to Ctrl+9 for the calculator types. See `docs/releases/v1.11.0.md`.

| Release | Theme | Status |
|---|---|---|
| [Step zero](#step-zero--prove-the-hard-parts) | Prove the hard parts | Two of five done: exact arithmetic, the shared look |
| [First alpha](#first-alpha--010-alpha1) | A plain calculator you can trust | Released for testing |
| [v1.0](#v10--the-plain-calculator-finished) | The plain calculator, finished on all three systems | Planned |
| [v1.1](#v11--scientific-and-units) | Scientific, and units | Released as 1.2.0 and 1.3.0 |
| [v1.2](#v12--money) | Money: loans, savings, percentages | Released as 1.4.0 |
| [v1.3](#v13--graphs) | Graphs | Released as 1.5.0 |
| [v1.4](#v14--steps-one) | Show the work, part one: sums, fractions, equations | Released as 1.6.0, 🛡️ |
| [v1.5](#v15--steps-two) | Show the work, part two: algebra and calculus | Released as 1.7.0, 🛡️ |
| [v1.6](#v16--currency-rates) | Currency rates (the one online feature, off until you turn it on) | Released as 1.8.0 |
| [v1.7](#v17--tax-estimates) | Tax estimates | Released as 1.9.0, 🛡️ |
| [Later](#later--only-if-needed) | Phone, programmer mode, working with the other apps | Ideas |
| [Ongoing](#ongoing--polish--distribution) | Polish & distribution | Ongoing |

## What each kind of calculator is

| Kind | What it does | Needs a maths engine? |
|---|---|---|
| Basic | + − × ÷, percent, brackets, memory, history. Exact: 0.1 + 0.2 is 0.3. | No |
| Scientific | Powers, roots, logs, trig (degrees or radians), constants, factorials, big numbers, fractions. | No (Math.js, a library; see the [design note](docs/design-note.md)) |
| Units | Length, weight, volume, temperature, speed, area, time, data size, with the conversion shown. | No |
| Money | Loan and mortgage payments with a full schedule, savings growth, discount, tip, sales tax, split a bill. | No |
| Graphing | Type a formula, see the curve; zoom, trace, intersections. | No (a small plotting library) |
| Step by step | Algebra and calculus answers with each step written out in words, like SymbolLab. | **Yes**: this is the one that needs a real algebra engine (SymPy is the lead choice) |
| Currency | Convert between currencies with rates you fetch yourself, marked with their date. | No, but it is the one feature that goes online |
| Tax estimates | An estimate of income tax or a quarterly self-employment payment, from your own figures and the tax year's published tables. | No, but it needs yearly data kept up to date |

## Step zero — Prove the hard parts

Not a release. Five things decide whether the plan works, and each is cheap to test now and expensive to find out later. Each is a small throw-away program, tried on Windows, Mac and Linux, with the result written into [the design note](docs/design-note.md).

| Task | Size | Details |
|---|:-:|---|
| The algebra engine, measured | M | Run the same twenty problems (a quadratic, a system of two equations, a derivative, an integral, a limit, simplify and factor) through SymPy in Pyodide, Nerdamer and Algebrite. Write down: does it answer correctly, how many megabytes it adds to the installer, how long until the first answer after the app opens, and whether it works with no internet. Read every package's licence from the package itself (SymPy's own dependency, mpmath, shows no licence on PyPI's page, so it must be read from the files). 🛡️ |
| Is the arithmetic exact | S | A table of five hundred sums with known answers (including 0.1 + 0.2, long divisions, very large and very small numbers, repeating decimals). The program's answer, to the last digit, must equal the table, on all three systems. The table is checked against SymPy on the developer's computer, which does not ship. |
| Can steps be written without a step-writing library | M | Pick three problem kinds (a linear equation, a quadratic by the formula, a derivative by the product rule). Show the steps for each as plain sentences from a small rule list the app owns. Tells us whether "show the work" is a rule list we write (our plan) or something we have to find. |
| The shared look in a calculator | S | Take in recon-theme's contrast tests and run them over every theme and every look with this app's own screens (the keypad, the display, the history list). Needs the margin of 4.7:1 or more. |
| Tax data: where from, and who may use it | S | Find where the tax year's official figures are published, whether they can be copied into a bundled file, and what has to be said on the screen. Check the same for the currency source of v1.6. 🛡️ |

## First alpha — `0.1.0-alpha.1`

🙋 A test build for the owner and a friend, on Windows (decision 6). It does one job: the plain calculator, exactly right. No graphs, no steps, no money screens.

| Feature | Size | Details |
|---|:-:|---|
| The keypad and the keyboard | M | Digits, + − × ÷, percent, brackets, clear, backspace, plus-minus. Every key reachable from the keyboard. Type or paste a whole sum ("12.5% of 80 + 3"). |
| Exact answers | M | Numbers are held exactly: 0.1 + 0.2 shows 0.3, 1 ÷ 3 shows how many digits you chose. A sum that can't be done (divide by zero) says so in words. |
| History | S | Every sum and its answer in a list, kept on this computer only. Click one to bring it back. Clear it with one button, or turn history off. |
| Copy | S | Copy the answer, or the whole sum with its answer, as plain text. |
| Memory | S | M+, M−, MR, MC, shown on screen. |
| The shared looks | S | All the shared themes from recon-theme v0.4.0, the Auto choice, and the three finishes (Solid, Metallic, Glass). Already in the skeleton; the alpha adds the real screens. |
| Installer | M | A Windows installer and a portable file. No account, nothing else to install. |

**The alpha is done when:** the five hundred sums pass, the contrast tests pass in every theme and look, and the owner has used it for a week without finding a wrong answer.

## v1.0 — The plain calculator, finished

The alpha, on all three systems and ready for anyone.

| Feature | Size | Details |
|---|:-:|---|
| Windows, Mac and Linux installers | M | Built and tested by the automated tests on all three. Mac and Linux are tested on real machines only if the owner has them (decision 6). |
| Updates | S | The app checks for a new version. It asks the first time, can be switched off, and sends only the request for the version number ([decision 7](docs/decisions.md)). |
| Reading it out | S | A screen reader says each key, the sum and the answer; the display has a live region. Large-text mode. |
| Help page and privacy page | S | One page that says in plain words what the app keeps (history, settings) and what it never does (send anything). |
| Settings you can move | S | Digits shown, decimal point or comma, thousands separator, and which look. Export and import as a file. |

## v1.1 — Scientific and units

| Feature | Size | Details |
|---|:-:|---|
| Scientific keys | M | Powers and roots, e and π, logs, trig and inverse trig, hyperbolic functions, factorial, degrees and radians (always shown on screen), fractions, scientific notation. |
| Big and small numbers | S | Answers with many digits are shown fully, not cut to a rounded float, and copy exactly. |
| Unit conversion | M | Length, mass, volume, temperature, area, speed, time, data size, energy, pressure. Type "5 km in miles". The unit table is a file we own, with its source. |
| A saved list of your own constants | S | Name a number (a tax rate, a conversion) and use it in later sums. Kept on this computer. |

## v1.2 — Money

| Feature | Size | Details |
|---|:-:|---|
| Loans and mortgages | M | Payment, total interest, and the full schedule month by month; extra payments; copy the schedule as a table or save it as a CSV. |
| Savings and interest | S | Compound growth with regular deposits; the same table. |
| Everyday money | S | Percent change, discount, tip, sales tax, split a bill, unit price. |
| Rounding rules | S | Money rounds to the cent the way the screen says, and the screen says how (bank rounding or half up). |

## v1.3 — Graphs

| Feature | Size | Details |
|---|:-:|---|
| Plot a formula | M | Type y = something; see the curve. Several curves on one graph. Zoom and move. |
| Read it | S | Trace a point, show where two curves cross, where a curve crosses zero, and its high and low points. |
| Save the picture | S | Copy or save the graph as a picture. Colours come from the theme and stay readable. |
| Describe it in words | S | A text summary of the curve for people who can't see it ("rises, peaks at …"). |

## v1.4 — Steps, one 🛡️

🙋 "Show the work", the way SymbolLab does, for the maths school starts with. The engine is whichever step zero shows to be right (decision 3). The rule: **every step is a rule we can name**, and the final answer is checked a second way before it is shown.

| Feature | Size | Details |
|---|:-:|---|
| Arithmetic with working | M | Long division, fractions added and reduced, percent, order of operations, each line explained. |
| Linear equations | M | Solve for x, with the balance steps ("subtract 3 from both sides"). |
| Quadratics | M | By factoring, by the formula and by completing the square, with the steps of the one used. |
| Systems of equations | M | Two equations, two unknowns: by substitution or elimination. |
| Check the answer | S | Put the answer back into the problem and show that it holds. If the engine's answer and the check disagree, the app says so instead of showing a wrong answer. 🛡️ |
| A step is a sentence | S | Every step has a plain-words line and the maths itself, typeset. A "why" for each. |

## v1.5 — Steps, two 🛡️

| Feature | Size | Details |
|---|:-:|---|
| Simplify, expand, factor | M | With the rule named at each line. |
| Derivatives | M | Power, product, quotient and chain rules, each shown. |
| Integrals | L | Basic rules, substitution, by parts. The engine's own step list is used where it has one (SymPy does for integrals, as we understand it: **check**); steps for the rest are ours. |
| Limits | M | Direct, factoring and the common standard limits. |
| "I can't show steps for this" | S | When there is an answer but no honest steps, the app gives the answer and says there are no steps, rather than invent some. |

## v1.6 — Currency rates

🙋 The one online feature, and the app is clear about it: **off until you turn it on**, and it says what it sends.

| Feature | Size | Details |
|---|:-:|---|
| Convert currencies | M | A rate list with the date and the source on screen. Works offline from the last list saved. With no list yet, the app says so; it does not guess. |
| One address, and what it gets | S | The app may reach one named address (decision 4), asks for rates only, and sends no sum and nothing about you. The address is written in the privacy page. |
| Turn it off for good | S | A switch that stops it, and a button that deletes the saved list. |

## v1.7 — Tax estimates 🛡️

🙋 The owner's idea of IRS-style calculators. **An estimate, never advice, never a filed form.** The app is not the IRS and does not look like it, and says so on screen.

| Feature | Size | Details |
|---|:-:|---|
| One tax year of US federal income tax | L | Filing status, standard or itemised deduction, brackets, credits you type in. Shows how the number was made, line by line, so it can be compared with a return. The year's figures are in a file we own, with the date and where they came from. |
| Quarterly estimated tax for people who work for themselves | M | Self-employment tax and the four payment amounts. The case that fits the Recon Towers apps' authors best. |
| Paycheck check | M | Take-home pay from a gross figure, with withholding. |
| Saved scenarios | S | A scenario is kept on this computer only if you save it, with a name you choose, and one button deletes them all. |
| The yearly update | S | Each new tax year is a data file and a test table, released as a patch; a year's figures are never changed after the year has gone (the old file stays for old scenarios). |
| Other countries | — | Not planned. A country is added only if the owner names it and a source for its tables is checked (decision 5). |

## Later — only if needed

| Idea | Details |
|---|---|
| Phone | A phone version of a calculator is easy to use and easy to build, since it has no files to sync. It would follow the way the Reader's phone plan goes (a Capacitor app sharing this app's web code), so wait until that plan is decided. |
| Programmer mode | Hex, binary, octal, bit operations. |
| Statistics | Mean, spread, regression from a pasted list. |
| Link every Recon app on first launch | 🙋 The owner's idea (9 December 2026), for every app, built once in recon-core. The app asks once, "Link all of them?", and each app then asks for its own Link click, so one "yes" never links everything silently. Plan only: nothing is built until the owner says. |
| "Open in RT Media Player / RT Photos" | 🙋 The owner's idea (9 December 2026). Shown only when that app is installed; otherwise a file opens in the system's usual program. Only a shortcut, so this app stays standalone. Waits for Media Player and Photos to reach 1.0. Plan only. |
| Work with the other apps | Hand a result to RT Author Desk (for example the quarterly tax figure) through App Link. Only if the owner asks, and never required. |
| Other languages | The app's words in the suite's other languages, once the suite has a shared way to do it. |
| Retire the old Recon Calculator install through an update | 🙋 The hub's plan (19 December 2026). The 1.1.0 rename leaves any Recon Calculator install as it is, working beside RT Calculator. Moving people over is a later update, not part of 1.1.0. Proposed design: the update runs while the app is closed and moves the old install into the new RT folder; the old folder is kept until the move is verified, and the update rolls back by itself if anything fails; shortcuts and file associations are re-pointed to the new place; user data is copied and never deleted; the update path is tested on a clean Windows VM and on a real old install before it ships. Plan only: nothing is built until the owner says. |
| Add-ons from outside | Not for now: add-on code would run with the app's access. |

## Ongoing — Polish & distribution

- The icon is done: the owner picked it on 7 December 2026 (calculator keys at dusk with a graph on the screen, `build/icon.svg`). A banner is still to make.
- `THIRD_PARTY_NOTICES.md` kept in step with every library, with the licence read from the package.
- A website page at recontowers.com once there is a release.
- Release builds from the tag, signed where the owner has certificates.
