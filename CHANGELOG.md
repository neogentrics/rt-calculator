# Changelog

## [Unreleased]

Nothing yet.

## [1.12.1] - 2026-12-24

### In short

- **Support us on Patreon:** About has a button that opens the page in your browser.
- **About:** It opens as a window in the app's own colours.

### Changed

- About is a window in the app's own theme, not a system message box ([#74](https://github.com/neogentrics/rt-calculator/issues/74)).

## [1.12.0] - 2026-12-24

### In short

- **Colours:** Fourteen colour families, each light and dark, with Light, Dark or Auto as a choice of its own.
- **Looks:** The looks are drawn again and differ clearly, from brushed steel to neon tubes and an old monitor.
- **Replaced colours:** If your colour theme was one that was taken out, its family takes its place and the app says so once.

### Changed

- The shared theme is recon-theme v0.12.0.
- Round corners on the bars, panels and keys; High Contrast has a light version as well as a dark one.
- View, Theme lists Light, Dark, Auto and the colour families.
- A key under the pointer is ringed, in every look.

## [1.11.2] - 2026-12-24

### In short

- **Narrow window:** Making the window narrow keeps the keys; History steps aside and comes back when there is room.
- **Full screen:** The keys, Steps and the Money, Programmer, Statistics and Dates screens use the whole width.
- **Quiet keys:** A key with nothing to do, such as MR with an empty memory, now says so on the screen.

### Fixed

- Narrowing the window with History open hid the whole calculator behind History ([#69](https://github.com/neogentrics/rt-calculator/issues/69)).
- The keypad and Steps stopped growing part of the way, leaving empty bands beside them in a large window ([#71](https://github.com/neogentrics/rt-calculator/issues/71)).
- M+, M−, MR, MC, =, ±, C and Backspace with nothing to work on changed nothing on the screen; only a screen reader was told ([#70](https://github.com/neogentrics/rt-calculator/issues/70)).
- Clear history with no history did nothing visible ([#70](https://github.com/neogentrics/rt-calculator/issues/70)).
- The Check for updates box in Preferences sat apart from its label ([#71](https://github.com/neogentrics/rt-calculator/issues/71)).

## [1.11.1] - 2026-12-24

### In short

- **Named numbers:** Preferences asks before it throws away a name or number you typed and did not add.
- **Linux icon:** The app shows its own icon in the menu and the dock, not a blank one.
- **Exit:** On Linux the File menu no longer shows Ctrl+Q for it; Ctrl+Q subtracts from memory.
- **Mac files:** They join each release a little after the Windows and Linux ones.

### Changes

- Fixed: Escape, Close and a click outside Preferences ask "Keep editing" or "Throw away" when a name or number is typed.
- Fixed: the .rpm and .deb install the icon in the sizes a Linux desktop looks for (it was only 1024×1024, which Fedora does not read).
- Changed: the Mac files are added to a release when they are ready, so a release does not wait for them.

## [1.11.0] - 2026-12-23

### In short

- **Dates:** the time between two dates, with working days, or the date so long before or after another.
- **Ctrl+1 to Ctrl+9** change the calculator type.

### Changes

- Added: Dates in the list at the top left and in the View menu, and a key for each type.

## [1.10.0] - 2026-12-23

### In short

- **Programmer mode:** whole numbers in decimal, hex, octal and binary, with bit operations.
- **Statistics:** paste a list for the mean, median, spread and more, or pairs for a line of best fit.

### Changes

- Added: Programmer and Statistics in the list at the top left and in the View menu.

## [1.9.0] - 2026-12-23

### In short

- **Tax estimates** (United States, tax year 2026), on the Money screen: income tax, quarterly payments for the self-employed, and a paycheck.
- **Every line shown,** with the brackets, so it can be compared with a return.
- **An estimate, not advice.** State taxes and several special rules are left out, and the screen says so.

### Changes

- Added: Income tax 2026, Quarterly tax 2026 and Paycheck 2026 tools.
- Added: tax figures can be saved by name on this computer, and all deleted at once.

## [1.8.0] - 2026-12-23

### In short

- **Currency.** Money, then Currency: convert with the European Central Bank's daily rates.
- **Off until you turn it on.** It asks one address for the rate list and sends nothing you type.
- **Works offline** from the last list saved, and one button deletes it.

### Changes

- Added: a **Currency** tool on the Money screen, with the rate list's date and source shown.
- Changed: the privacy wording names the two things that can go online, and only when turned on.

## [1.7.0] - 2026-12-23

### In short

- **Algebra.** On the Steps screen, choose **Simplify**, **Expand** or **Factor** and type an expression in x.
- **Calculus.** Derivatives, integrals and limits, each with the rule named at every line.
- **Honest.** Where there is no rule here for a problem, the calculator says so.

### Changes

- Added: **What to do** on the Steps screen: simplify, expand, factor, derivative, integral and limit.
- Added: the power, product, quotient and chain rules; standard integrals, substitution and integration by parts; limits by factoring, standard limits, L’Hôpital’s rule and highest powers.
- Added: every answer is checked before it is shown.

## [1.6.0] - 2026-12-23

### In short

- **Show the work.** Choose Steps in the list at the top and type a sum or an equation: every line says what was done and why.
- **Equations.** Linear equations, quadratics (factoring, formula or completing the square) and two equations with x and y.
- **Checked.** Each answer is checked a second way before it is shown, and when there are no honest steps the calculator says so.

### Changes

- Added: a **Steps** screen: sums one operation at a time, long division, linear equations, quadratics, and pairs of equations by substitution or elimination.
- Added: **Copy answer** and **Copy steps**.
- Added: what is in the Steps box and the method chosen are kept when you close.
- Changed: the formula boxes on the Graph screen are wider.

## [1.5.0] - 2026-12-23

### In short

- **Graphs.** Choose Graph in the list at the top and type a formula with x, such as x² − 4.
- **Read the curve.** Where it crosses zero, its high and low points, where two curves cross, and what it does in words.
- **Keep the picture.** Copy it, or save it as a PNG.

### Changes

- Added: a **Graph** screen with up to six curves, each with its own colour and kind of line; drag and wheel or the keyboard to move and zoom; **Fit height**; **Trace**; a list of points; a description in words; radians or degrees; your own named numbers in formulas.
- Added: **Copy picture**, **Copy points** and **Save picture**.
- Added: your formulas and the view are kept when you close.

## [1.4.0] - 2026-12-23

### In short

- **Money.** Loans, savings, discounts, tips, sales tax and splitting a bill: choose Money in the list at the top.
- **See every month.** A loan or a savings plan is laid out month by month, to copy or save for a spreadsheet.
- **Your choice of rounding.** Half a cent goes up, or bank rounding, and the screen says which.

### Changes

- Added: a **Money** screen. Loans and mortgages (monthly payment, total interest, the schedule, extra payments each month or once), savings with monthly amounts, percent change, discount, tip, sales tax added or included, splitting a bill to the cent, and unit price.
- Added: a month-by-month table, with **Copy the table** and **Save as CSV**.
- Added: the rounding rule, half up or bank rounding. What is typed in the boxes is kept when you close.
- Changed: **Preferences** is as large as Help, so there is much less scrolling in it.
- Changed: **What's new** is now the same window the other Recon Towers apps use (recon-core v0.10.0).

## [1.3.0] - 2026-12-23

### In short

- **Convert units.** Type 5 km in miles, or choose Units in the list at the top.
- **Name your own numbers.** Give a tax rate or a rent a name in Preferences and use it in sums.
- **This window.** After an update the calculator says what changed. It is also under Help.

### Changes

- Added: unit conversion, typed in any calculator (**5 km in miles**, **100 °F in °C**, **(2 + 3) ft to m**) or on the new **Units** screen. Length, weight, volume, temperature, area, speed, time, data size, energy and pressure, worked with the exact official factors.
- Added: **My numbers** in Preferences: name a number and use the name in a sum. History keeps the number itself.
- Added: a **What's new** window, once after an update, and under Help whenever you want it.
- Changed: the build's GitHub Actions are newer versions.

## [1.2.0] - 2026-12-23

- Added: **Scientific** beside **Basic**, chosen from a list at the top or in the View menu ([#50](https://github.com/neogentrics/rt-calculator/issues/50)): powers, square and cube roots, ln and log, trigonometry and its inverses and hyperbolics, degrees or radians (shown on screen), factorial, π, e, |x| and ×10ˣ. Exact results stay exact; anything that has to be rounded is worked to 40 digits with decimal.js 10.6.0 (MIT) and marked ≈.
- Changed: keys are coloured by what they do, following the theme; High Contrast outlines them in different styles ([#44](https://github.com/neogentrics/rt-calculator/issues/44)).
- Fixed: in a large window the keys no longer grow out of proportion to the text and the pop-ups; the narrow layout is as it was ([#45](https://github.com/neogentrics/rt-calculator/issues/45), [#38](https://github.com/neogentrics/rt-calculator/issues/38)).
- Fixed: closing keeps the typed sum and the memory, quietly, and brings them back ([#46](https://github.com/neogentrics/rt-calculator/issues/46)).
- Fixed: long answers are whole in History ([#47](https://github.com/neogentrics/rt-calculator/issues/47)); Preferences keeps one height on every section ([#48](https://github.com/neogentrics/rt-calculator/issues/48)); Help closes on a click outside and Ctrl+A selects the sum ([#49](https://github.com/neogentrics/rt-calculator/issues/49)).
- Changed: Help is a **Help Center** like the other RT apps have: named topics, one page at a time, a search, and a list of topics that folds into one box in a narrow window ([#51](https://github.com/neogentrics/rt-calculator/issues/51)).
- Added: History can be made wider or narrower, by dragging the line beside it or with the arrow keys, and stays that way ([#52](https://github.com/neogentrics/rt-calculator/issues/52)).
- Changed: the app's name is no longer repeated in the window ([#53](https://github.com/neogentrics/rt-calculator/issues/53)); **Copy answer** and **Copy sum** are in the header, one **Copy** button in a narrow window ([#54](https://github.com/neogentrics/rt-calculator/issues/54)).
- Added: a **Theme** button in the header. The shared theme is recon-theme v0.7.2: looks that can be seen on every colour, outlined buttons in High Contrast, and the new picker layout.
- Added: an installed copy lists itself for the other Recon Towers apps ([#35](https://github.com/neogentrics/rt-calculator/issues/35)); the Windows uninstaller takes its line out.
- Added: a Fedora `.rpm`. Changed: the AppImage has a static runtime and no longer needs libfuse2.
- Changed: semver and minimatch are raised past the versions with advisories.
- Added: the shared system check from recon-core v0.8.0 (`src/main/core/system-check/`). The Windows installer stops on a Windows older than 10 version 22H2 (build 19045), on 32-bit Windows and on Windows Server, before anything is written; a silent install ends with exit code 1633. The portable file says the same when it starts. A copy already installed keeps working, and the updater offers it nothing there and says why.
- Changed: CI proves both sides on the Windows runner (which is a server): the real refusal, a faked old Windows, and an install on a faked supported one. The test overrides are in the recon-core piece's README.

## [1.1.1] - 2026-12-22

- Added: the shared updater from recon-core v0.7.0 (`src/main/core/updater/`, locked by `core-main.lock`, taken in with `scripts/core-main-sync.mjs`). An installed Windows app and a Linux AppImage download an update in the background and offer **Restart to update** on the shared card (quit first, so nothing is lost; if the person never presses it, it installs when the app is next quit); the portable file, the `.deb`, the `.tar.gz` and the Mac app are told and given the download page. Help gets **Restart to Update (version)** when one is ready.
- Changed: still off until the person says yes. The first-time question and the switch in Preferences say what is now downloaded; the scheduled checks are held back until the answer is yes (`src/main/updates.js`), and **Check for Updates** still asks once whatever the switch says.
- Changed: the network locks let exactly one thing through, the updater's own requests (no page behind them) to GitHub's hosts over https (`updates.allowRequest`, and the name-lookup rules in `updates.RESOLVER_RULES`); a page still gets its own files and nothing else. Tests and a probe on the real Electron prove both sides.
- Changed: the old update check (`src/main/update-check.js`, which only told) is gone. Its tests went with it; `test/updates.test.cjs` and the rewritten `test/update.e2e.cjs` cover the new one (a made-up updater stands in for GitHub, set by `RTCALC_UPDATE_FAKE` in a copy that is not packaged; `RTCALC_DISABLE_UPDATES` turns updates off).
- Added: the build publishes the update feeds (`latest.yml`, `latest-linux.yml`, the installer's `.blockmap`), CI fails if they are missing or name another version, and the release carries them.
- Changed: the shared theme is recon-theme v0.7.0 (`theme.lock`, taken in with `scripts/theme-sync.mjs`, which now also fills sub-folders). `fonts.css` follows `theme.css`; `backdrop.css` and `picker.css` follow the looks; `buttons.css` is still last. Every look is now carried behind the whole window (the body). No element is marked `class="screen"`: the calculator has no separate full-window screen (Preferences and Help are dialogs, and marking the main area hid the Glass desk behind it and failed the contrast test).
- Added: one shared picker in Preferences replaces the Theme and Look boxes, with the colours (and this app's own **Auto**), the looks, Crystal's blue version, and the typefaces: this app's three (sans serif, serif, monospace; the saved names `sans`, `serif`, `mono` still work), the theme's own, and six that ship with the app (Atkinson Hyperlegible Next, Lexend, OpenDyslexic, Inter, Literata, JetBrains Mono). The typeface is used on the display, the answer and the keys.
- Added: a person can add a font file (woff2, woff, ttf or otf, 5 MB, up to 40). It is checked, kept as a plain file in the app's own data folder (`fonts`, through `createFolderStorage` and four handlers, `fonts:list|read|write|remove`), and put back at the next start. It stays on that computer: a settings file names no added font. The Content-Security-Policy now allows `font-src 'self'`; the window still reaches nothing outside.
- Changed: the page is a module (`<script type="module">`) so it can import the shared picker. The saved settings gain `crystal` and `font`; an unknown value falls back as before. `test/appearance.e2e.cjs` is new; the contrast test now reads the looks from `looks.json`.
- Added: the six typefaces, each under the SIL Open Font License 1.1, and electron-updater and its libraries in `THIRD_PARTY_NOTICES.md`, with their licences (MIT, ISC, BlueOak-1.0.0 and the Python Software Foundation licence for argparse).

## [1.1.0] - 2026-12-19

- Changed: the app is now **RT Calculator** (it was Recon Calculator), one of the RT Essentials apps with RT Photos and RT Media Player. The window title, About, menus, Help, README and the other docs, the installer and its shortcuts, the package name and the repository address (`neogentrics/rt-calculator`) all say so. The names recon-core and recon-theme are not changed.
- Changed: new app id (`com.neogentrics.calculator`, in the Reader's pattern) and install folder (`RT Calculator`), so it installs as a separate app. An installed Recon Calculator keeps its folder, app id, shortcuts and update feed and keeps working; the new installer never touches, moves or removes it. The first screen of the Windows installer, the release notes and the README say so. Nothing here retires the old install (see the ROADMAP, Later).
- Changed: file names are `RT-Calculator-Setup-<version>.exe`, `RT-Calculator-<version>-Portable.exe`, `RT-Calculator-<version>-mac-<arch>.dmg` and `RT-Calculator-<version>-linux-<arch>.<ext>`. The update check asks `rt-calculator`'s releases.
- Added: the first start copies settings, history and the window place once, offline, from the Recon Calculator folder (src/main/legacy-data.js). The old folder is only read, never changed or deleted; a file that can't be copied is read from the old folder for that session.
- Changed: the update check follows GitHub's forward for a renamed repository (a 301 to `api.github.com/repositories/<number>/releases`: same host, https, that path only, at most 3 hops) and refuses any other redirect. Recon Calculator 1.0.1 and earlier do not follow it, so they will not show a notice for 1.1.0.
- Added: checks (`test/coexist.test.cjs`) that this app keeps its own app id, name, shortcuts and folders, claims no file types or web-address handlers, and never changes or removes anything in the old Recon Calculator folder.
- Changed: settings files now say `RT Calculator`; files exported by Recon Calculator still import.
- Changed: the test and build settings named `RCALC_*` are now `RTCALC_*`.
- Not changed: the old release notes and the entries below, which say what was true then.

## [1.0.1] - 2026-12-16

- Fixed: the third-party notices list the libraries the Linux AppImage carries, with their licences (libindicator is GPL 3), the exact versions of libindicator and libappindicator, and where their source is. WinShell and `elevate.exe`, which the build takes out, are no longer listed.

## [1.0.0] - 2026-12-15

- Added: five more looks, Neon Glow, Matte, Retro CRT, Holographic and Carbon (recon-theme 0.6.0).
- Changed: the portable file is now named `Recon-Calculator-<version>-Portable.exe`.
- Added: a Linux AppImage, beside the `.deb` and the `.tar.gz`. CI starts it and runs the app test on it.
- Changed: a release tag now publishes the Windows, Mac and Linux files together, with one list of checksums. CI builds and tests all three before it publishes any.
- Changed: the Windows installer no longer includes the WinShell plug-in (its licence is unclear) or `elevate.exe`. The shortcuts are the same.
- Changed: Preferences has sections (Appearance, Numbers, Settings file) with a list to choose from, is as tall as the section on show, and closes when you click outside it, like RT Markdown Reader's and RT Story Tracker's.
- Added: the Crystal look (cut and bright), beside Solid, Metallic and Glass, in Preferences and the View menu. From recon-theme 0.5.0.
- Changed: buttons, the keys included, take a colour from across the wheel from the theme's own, so they stand apart from what is behind them in every theme and look (recon-theme 0.5.0). The `=` key keeps the theme's main colour.
- Changed: Clear history is a standard button like the others. In Glass a dialog keeps more of its own colour, so that the notes in Help stay readable over the coloured keys.
- Added: the window opens at the size, place and monitor it was last on, and on the main screen if that monitor is gone.
- Added: a decimal comma and a thousands separator (none, the other mark, or a space), in Preferences. History is saved the same way whatever you choose, so old sums keep their meaning.
- Added: export and import settings as a file, from the File menu or Preferences.
- Changed: a number starting with 0 is no longer read as grouped thousands, so "0,125" is refused instead of meaning 125.
- Added: Mac (`.dmg`) and Linux (`.deb`, `.tar.gz`) packages, built and tested by CI. They are not signed, and releases don't publish them yet.
- Changed: the CI workflow's actions are pinned to full commit ids.
- Added: screen readers are told each keypad key, and the sum and its answer in words. History entries are read the same way.
- Added: large text, in Preferences or the View menu.
- Changed: the third-party notices now give the licence of each Windows installer part, read from its author, and include the LGPL text.
- Added: an update check. The first time, the app asks whether it may look for a newer version; the answer is kept and can be changed in Preferences (Check for updates). When it is on, each start sends one request to GitHub for the list of released versions, and nothing else: nothing about you, your sums or your settings, and nothing is downloaded or installed. A newer version shows the shared update card (Later leaves a dot on Help), and its button opens that version's download page. Help ▸ Check for Updates… and Preferences ▸ Check now ask once, whatever the switch says. The answer is not part of exported settings. (This is a release-page item: the page for the release that includes it must say that this feature goes online and that it is off until you say yes.)

## [0.1.0-alpha.3] - 2026-12-07

- Added: a menu bar (File, Edit, View, Help) like the other Recon Towers apps.
- Changed: Theme, Look and the number of digits are now in Preferences (Ctrl+,). Theme and Look are also in the View menu.

## [0.1.0-alpha.2] - 2026-12-07

- Fixed: the theme menu has room for its longest name (Auto now reads "Auto (system)"), and the window opens a little wider.
- Fixed: Help opens at its top.
- Fixed: dragging across the keys no longer highlights their labels.
- Fixed: the numbers on the keys and the display grow with a large window.

## [0.1.0-alpha.1] - 2026-12-07

- The calculator: keypad and keyboard, whole sums typed or pasted, exact answers, percent, brackets, plus-minus, and errors in words.
- History kept on this computer, with one button to clear it and a switch to turn it off. Copy the answer or the whole sum. Memory (M+, M−, MR, MC).
- All the shared themes with Auto and the three finishes; digits shown can be chosen.
- A Windows installer (per person, no administrator rights) and a portable file. Neither is signed.

### Before it

- The plan: [roadmap](ROADMAP.md), [design note](docs/design-note.md) and [decisions](docs/decisions.md), written 1 December 2026.
- Step zero: exact arithmetic with 500 known answers checked against SymPy, and the calculator's screens measured for contrast in every theme and look ([results](docs/design-note.md#9-step-zero-results)).
- The skeleton: policy files, issue forms, the shared theme at recon-theme v0.4.0 (`scripts/theme-sync.mjs`, `theme.lock`), a window that draws the theme picker from the shared list and refuses every web request, tests, and CI on Windows, Mac and Linux.
