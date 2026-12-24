'use strict';
// The menu bar, laid out as in the other Recon Towers apps: File, Edit, View, Help, with Preferences ending the Edit
// menu (in the app menu on a Mac). There is no Reload and no link to a web page. The page does the work: a command
// is sent to it by name.

// The looks come from the shared looks.json (passed in by main.js), so none is named here.

/** `send(command, value)` tells the page; `settings` ticks the chosen theme and look. */
function menuTemplate({ send, about, themes, looks: lookList, settings, version, restart = null, onRestart, mac = false }) {
  const item = (id, label, accelerator, extra = {}) => ({ id, label, ...(accelerator ? { accelerator } : {}), click: () => send(id), ...extra });
  const preferences = item('preferences', 'Preferences…', 'CmdOrCtrl+,');
  const aboutItem = { id: 'about', label: `About RT Calculator ${version}`, click: about };
  const families = themes.families || [];
  const chosen = themes.themes.find((t) => t.id === settings.theme)?.family || families[0]?.id;
  const shade = settings.themeMode || 'auto';
  const tone = (id, label) => ({ id: `theme-mode:${id}`, label, type: 'radio', checked: shade === id, click: () => send('theme-mode', id) });
  // Ticks, not radio buttons: Electron ticks the first of any run of radio buttons that has none, which would show a
  // colour chosen in every group.
  const family = (f) => ({ id: `theme-family:${f.id}`, label: f.label, type: 'checkbox', checked: chosen === f.id, click: () => send('theme-family', f.id) });
  const groups = themes.groups
    .map((g) => ({ label: g.label, submenu: families.filter((f) => f.group === g.id).map(family) }))
    .filter((g) => g.submenu.length);
  const looks = lookList.looks.map(({ id, label }) => ({ id: `look:${id}`, label, type: 'radio', checked: (settings.look || 'solid') === id, click: () => send('look', id) }));

  // Ctrl+1 to Ctrl+9 (Cmd on a Mac), in the order of the list at the top left.
  let key = 0;
  const mode = (id, label) => ({ id: `mode:${id}`, label, accelerator: `CmdOrCtrl+${++key}`, type: 'radio', checked: (settings.mode || 'basic') === id, click: () => send('mode', id) });

  return [
    ...(mac ? [{
      label: 'RT Calculator',
      submenu: [aboutItem, { type: 'separator' }, preferences, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }],
    }] : []),
    {
      label: '&File',
      submenu: [
        item('settings-import', 'Import Settings…'),
        item('settings-export', 'Export Settings…'),
        { type: 'separator' },
        item('history-clear', 'Clear History'),
        // Electron would show Ctrl+Q beside Exit on Linux, but here Ctrl+Q subtracts from memory. Alt+F4 does close the
        // app, and the desktop handles that key itself.
        ...(mac ? [{ role: 'close' }] : [{ type: 'separator' }, { role: 'quit', label: 'Exit', accelerator: 'Alt+F4', registerAccelerator: false }]),
      ],
    },
    {
      label: '&Edit',
      submenu: [
        { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
        { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }, { type: 'separator' },
        item('copy-answer', 'Copy Answer'),
        // The page acts on this key itself. Here it is only shown.
        item('copy-sum', 'Copy Sum and Answer', 'CmdOrCtrl+Shift+C', { registerAccelerator: false }),
        ...(mac ? [] : [{ type: 'separator' }, preferences]),
      ],
    },
    {
      label: '&View',
      submenu: [
        item('history', 'Show or Hide History'),
        { type: 'separator' },
        mode('basic', 'Basic'),
        mode('scientific', 'Scientific'),
        mode('units', 'Units'),
        mode('money', 'Money'),
        mode('graph', 'Graph'),
        mode('steps', 'Steps'),
        mode('programmer', 'Programmer'),
        mode('statistics', 'Statistics'),
        mode('dates', 'Dates'),
        { type: 'separator' },
        { label: 'Theme', submenu: [tone('light', 'Light'), tone('dark', 'Dark'), tone('auto', 'Auto (system)'), { type: 'separator' }, ...groups] },
        { label: 'Look', submenu: looks },
        { id: 'large-text', label: 'Large Text', type: 'checkbox', checked: settings.largeText === true, click: () => send('large-text') },
        { type: 'separator' },
        { label: 'Zoom', submenu: [{ role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }] },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: '&Help',
      submenu: [
        item('help', 'Help Center', 'F1'),
        ...(restart ? [{ id: 'update-restart', label: `Restart to Update (${restart})`, click: onRestart }] : []),
        item('whats-new', 'What’s New'),
        item('update-now', 'Check for Updates…'),
        ...(mac ? [] : [{ type: 'separator' }, aboutItem]),
      ],
    },
  ];
}

module.exports = { menuTemplate };
