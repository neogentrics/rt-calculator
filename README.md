<div align="center">

<a href="ROADMAP.md"><img src="docs/brand/banner.png" width="100%" alt="RT Calculator by the Recon Towers Dev Department. Exact answers that stay on your computer."></a>

<br>

[![Status: alpha in testing](docs/brand/badges/status.svg)](ROADMAP.md)
[![Windows, macOS and Linux](docs/brand/badges/platforms.svg)](ROADMAP.md)
[![Licence: proprietary](docs/brand/badges/licence.svg)](LICENSE)

**[Download](#download)** &nbsp;·&nbsp; **[What it does](#what-it-does-now)** &nbsp;·&nbsp; **[What's next](#whats-next)** &nbsp;·&nbsp; **[Roadmap](ROADMAP.md)** &nbsp;·&nbsp; **[What's new](CHANGELOG.md)** &nbsp;·&nbsp; **[Get help](SUPPORT.md)**

</div>

<br>

A calculator for your own computer that gives exact answers. You won't need an account, and nothing you type is sent anywhere. It goes online for only two things, both off until you say yes: looking for updates (it asks GitHub for the list of released versions, and an installed copy that can replace itself downloads the new version from GitHub), and currency rates (it asks the European Central Bank for its daily list).

RT Calculator is one of the **RT Essentials** apps from the Recon Towers Dev Department, with RT Photos and RT Media Player. It stands on its own. It isn't part
of the writing and publishing apps (RT Markdown Reader, RT Story Tracker, RT Author Desk, RT Press and RT Audio Studio).

> **Status: 1.11, plain, scientific, unit conversion, money, graphs, step-by-step working, algebra and calculus.** The rest of the
> [plan](ROADMAP.md) is still to come. Nothing here is a promise of a date.

## Download

**Windows:** Windows 10 version 22H2 (build 19045) or later, 64-bit. Windows Server is not supported.

Get it from the [releases page](https://github.com/neogentrics/rt-calculator/releases). Each release has files for Windows, Mac and Linux; the Mac files can appear a few hours after the others.

| File | What it is |
|---|---|
| `RT-Calculator-Setup-<version>.exe` | Windows: installs it for you only |
| `RT-Calculator-<version>-Portable.exe` | Windows: nothing to install |
| `RT-Calculator-<version>-mac-arm64.dmg`, `-mac-x64.dmg` | Mac: Apple Silicon, and Intel |
| `RT-Calculator-<version>-linux-x86_64.AppImage` | Linux: make it executable and run it. No need to install libfuse2 |
| `RT-Calculator-<version>-linux-amd64.deb` | Linux: Debian and Ubuntu |
| `RT-Calculator-<version>-linux-x86_64.rpm` | Linux: Fedora |
| `RT-Calculator-<version>-linux-x64.tar.gz` | Linux: unpack and run `rt-calculator` |

RT Calculator was called Recon Calculator before 1.1.0. It installs as a separate app in its own folder. If you have Recon Calculator, it keeps working and is left alone: keep both, or remove the old one yourself when you are ready. Your history and settings are copied across once, on this computer, the first time RT Calculator starts, and the old copy is never deleted.

The files are not signed, so Windows will warn you: choose **More info**, then **Run anyway**. On a Mac, macOS blocks the first launch because the app is not notarised; allow it once in System Settings, under Privacy & Security.

### What it does now

- **Exact answers.** 0.1 + 0.2 is 0.3, checked against a table of 500 known sums.
- **Type or paste a whole sum,** with percent and brackets. Every key works from the keyboard.
- **Basic and Scientific.** Powers, roots, logarithms, trigonometry in degrees or radians, factorials, π and e. An answer that can't be written exactly is marked ≈.
- **Unit conversion.** Type *5 km in miles*, or use the Units screen: length, weight, volume, temperature, area, speed, time, data size, energy and pressure.
- **Your own named numbers,** such as a tax rate, to use in sums.
- **Money.** Loans and savings month by month (copy the table or save it as CSV), percent change, discount, tip, sales tax, splitting a bill and unit price, rounded to the cent by the rule you choose.
- **Currency,** with the European Central Bank's daily rates, off until you turn it on, and usable offline from the last list.
- **Tax estimates** (United States, tax year 2026): income tax, quarterly payments for the self-employed, and take-home pay, with each line shown. An estimate, not tax advice.
- **Dates:** days, weeks, months and working days between two dates, or the date so long before or after another.
- **Programmer mode:** decimal, hex, octal and binary, with bit operations in 8 to 64 bits.
- **Statistics:** mean, median, spread and quartiles of a pasted list, or a line of best fit through pairs.
- **Graphs.** Type a formula with x and see the curve; up to six together. Move, zoom and trace; the zero crossings, high and low points and crossings are listed, and each curve is described in words. Copy or save the picture.
- **Show the work.** Sums one operation at a time, long division, linear and quadratic equations and pairs of equations, each line with its reason and the answer checked a second way.
- **Algebra and calculus.** Simplify, expand and factor; derivatives, integrals and limits, with the rule named at each line.
- **Closing loses nothing:** the sum you were typing, the memory, your graphs and your equation are there next time.
- **History and memory,** kept on your computer. Clear history with one button, or turn it off.
- **Copy** the answer, or the whole sum, from the top of the window.
- **A Help Center** inside the app: named topics, one page at a time, with a search.
- **The shared Recon Towers themes, looks and typefaces,** each colour in light and dark with Auto following your system, six typefaces that come with the app and a way to add your own font, checked for readable contrast.

### What's next

These are plans, in order. None of them is built yet.

- **Show the work:** algebra and calculus answers with each step in plain words.
- **Currency rates,** the one online feature, off until you turn it on.
- **Tax estimates:** an estimate, not advice; not affiliated with the IRS.

| | |
|---|---|
| [Roadmap](ROADMAP.md) | Every release, what is in it, and what is left for later |
| [Design note](docs/design-note.md) | The main technical choices, with the options and the reasons |
| [Decisions](docs/decisions.md) | The questions the plan needed answered, and the owner's answers |

## Trying the code

For people working on the code. You need Node 22 or later. From the repository folder:

```
npm install
npm start
```

To check it:

```
npm test              the 500 sums and the other quick tests
npm run test:app      the app used by keys and keyboard (Linux without a screen: xvfb-run -a npm run test:app)
npm run test:looks    contrast in every theme and look
npm run smoke         the app starts and does a sum
npm run dist:win      a Windows installer and a portable file, in dist/
npm run dist:linux    an AppImage, a .deb, an .rpm and a .tar.gz (needs rpmbuild)
npm run dist:mac      disk images for Intel and Apple Silicon (on a Mac)
```

## Help, security and licence

- Something wrong, or an idea: use an [issue form](https://github.com/neogentrics/rt-calculator/issues/new/choose). A wrong answer counts: include the sum you typed.
- A security problem goes privately, as [SECURITY.md](SECURITY.md) says.
- [Contributing](CONTRIBUTING.md): the source is public, but code contributions are by invitation only.
- [Third-party notices](THIRD_PARTY_NOTICES.md): the open-source parts used, and their licences.
- Proprietary: see the [licence](LICENSE).
