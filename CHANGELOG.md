# Change history

## 0.6.1 — 2026-12-30

- Choose **More** on a calendar task or select a row in **My Tasks** for a compact preview. **Edit** opens the full editor.
- Choose **Change date**, pick a day, and click **Enter**. Both dates save together, including the task's formatting, pictures, completion, and team color.
- Moving one repeating task leaves the original schedule in place. The moved task becomes independent.
- The selected day stays visible in the task and shipping date pickers. Check the date beside **Enter** before saving.

## 0.6.0 — 2026-12-30

- Refreshed the calendar with translucent panels, compact task cards, and a separate month toolbar.
- The top bar fits whole shortcut buttons as the window changes size. Find extra shortcuts under **•••**.
- Click **Focus** to hide or restore both side panels. On small screens, open either panel over the calendar.
- Click **Aa** for formatting. Press **Ctrl+Enter** in a task to save and close.
- Personal shortcut settings, linked workbooks, and saved calendar data remain local to each computer.

## 0.5.2 — 2026-12-18

- Client Terminal replaces VPN in the Windows toolbar. The first click lets you choose the Client Terminal app on this computer.

## 0.5.1 — 2026-12-09

- **Open OrderList** opens the linked workbook in Excel from the Windows toolbar or OrderList settings. It uses the same file as the daily reminder refresh.
- If Excel or the linked workbook is unavailable, the shortcut shows a message in OrderList settings.

## 0.5.0 — 2026-12-09

- The Windows app can read a locally selected Excel OrderList and create one shipping reminder per customer and month using the earliest open ETD.
- Choose whether to refresh on first open each day or refresh manually. The workbook is read-only.
- Mark reminders Shipped to give them a dark blue banner, or select Change ETD to move a reminder from a small calendar. Changes are saved on that computer.

## 0.4.2 — 2026-12-09

- Updated the Windows update checker and download links after the GitHub repository moved. Install this version once from the release page to resume update notices.

## 0.4.1 — 2026-12-09

- Shaded Saturday and Sunday date boxes in light gray.
- Fixed blank space above rich text dropped or pasted into tasks so the first line appears on calendar cards.
- Added a blue Save & Close button next to the red Close button. Autosave is still available.
- Gave the Open network computer button a pale red background.

## 0.4.0 — 2026-11-04

- Repeating tasks with daily, weekly, monthly and yearly choices, date ranges, stop/resume, and edits synchronized to linked calendar tasks.
- Editable per-computer app and website shortcuts, installed app icons, and optional Chrome profile selection.
- Today, Tomorrow and This week task lists, with matching card shades and red/black completion status.
- Monthly shipment panel with SA, SE and SU sections, manually assigned invoice numbers, company/date/carrier fields and four completion checks.
- Windows Excel local test-copy updates: review additions, changes and deleted rows; create backups, block conflicting rows and verify saved values. No writes to the original network workbook. Microsoft Excel and matching monthly tabs are required.
- Shipment review follows red/black completion colors and includes English/Korean update instructions.
- Public downloads contain fictional samples only. Notes, network paths, app choices and workbook copies stay on each computer. Coworker calendar sync is not connected.


## 0.3.2 — 2026-10-30

- Both top paper corners flip upward to the next month; bottom corners flip downward to the previous month. Added subtle English/Korean labels.
- POS, VPN and Obsidian use per-computer app discovery and an optional native app picker. App paths and visibility stay local; missing apps open setup. Future shortcut slots can open an explicitly chosen app.
- Added a clean public web build with a Windows installer link. Browser notes stay in that browser; desktop app and network actions require the installed Windows edition.
- Includes the verified-download updater and older-helper migration fix from 0.3.1.


## 0.3.1 — 2026-10-29

- Balanced each day header: ++ at the far left, the date centered, and + at the far right.
- Added the Update now window with a verified installer download and a local backup. Update closes the saved Windows app, opens the normal installer and reopens the calendar afterward. Cancelled installations reopen the original app.
- Fixed first upgrades blocked by the older background helper. The installer requires the calendar window to close through its app mutex before clearing its own older runtime.

## 0.3.0 — 2026-10-29

- Added a glossy blue update button with an automatic release check when the app opens, honest offline status, a local backup before opening the official installer, and English/Korean guidance.
- Kept installation manual as requested. The app does not silently install software or notify users while closed.
- Centered date numbers across every day header while keeping add controls on the right.

- Enlarged weekday headings by 50 percent and made weekday names and date numbers bold.

- Shared task cards use a green left stripe in every view while keeping their pastel backgrounds.

- Halved the visible ++ controls, reduced task checkboxes by one-third, and made unfinished red task text bold.

- Team tasks and ++ controls now default to green. Completion turns task text and outlines black; reopening restores the saved color.
- Added manual whole-task colors for unfinished team tasks, preserved through deletion, Undo, save and backup.
- Replaced the team-task badge with grey Team not connected. A green neon Team connected style is reserved for a real future sync connection; local team mode is not a network connection.
- Updated English/Korean color guidance. Personal tasks keep red/black completion colors.

## 0.2.2 — 2026-10-29

- Replaced the public history with a project-only author identity.
- Added a release check that rejects personal author details.
- Kept the calendar features and local storage behavior unchanged.

## 0.2.1 — 2026-10-29

- Added a per-user Windows installer with English/Korean setup and desktop and Start menu shortcuts.
- Bundled Microsoft's WebView2 bootstrapper for PCs missing the display runtime.
- Added an Install button and simple coworker instructions.
- Kept saved data out of packages; uninstall leaves saved notes in place.

## 0.2.0 — 2026-10-29

- Raised red ++ controls and bold outlines for local team drafts.
- One-time enable flow, remembered mode and Settings off switch.
- Explicit Not connected status; live coworker sync remains future work.
- Top search focuses the sidebar and handles Windows network computer addresses on Enter.
- Keep search/settings buttons visible in narrower windows.


## 0.1.0 — 2026-10-29

- Created a separate clean coworker demo edition.
- Removed all real company entries and imports. Added only editable, deletable ABC/XYZ SAMPLE tasks and memos.
- Kept the existing editing, language, shortcut and filename-search features.
- Isolated saved data, browser storage, native app identity and loopback port from the working calendar.
