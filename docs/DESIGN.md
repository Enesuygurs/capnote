# Capnote design rules

These rules describe how the interface is built. Every change to the interface follows them, and anything that breaks one is a bug. The values are CSS custom properties in `src/renderer/css/01-base.css` (light theme on `:root`, dark theme on `[data-theme='dark']`). Components use the tokens, never raw values; the only raw values are the hairlines listed below.

## 1. Layout

The window has two layers:

- **Chrome** (`--chrome`): the titlebar and the sidebar share one background with no line between them. The titlebar holds the sidebar toggle on the left, the app name centered on the window, and the window buttons on the right (minimize and maximize are drawn to match the close icon's stroke).
- **Content panel** (`.main-content`, `--surface`): a rounded panel (`--radius-lg`, `--panel-shadow`) on the chrome, 8px from the right and bottom edge (and from the left edge when the sidebar is hidden).

```
+----------------------------------------------------------------------+
| [=]                           Capnote                [-] [o] [x]     |
| [mark] Capnote  [t][b] +------------------------------------------+   |
| [+ New note]          | Title                          [actions] |   |
| [search]              | meta                                     |   |
| [All | Today | Favs]  |------------------------------------------|   |
| NOTES 5      [+] [s]  | page body                                |   |
| rows                  |                                          |   |
|                       |                                          |   |
| [gear Settings] [a][g]+------------------------------------------+   |
+----------------------------------------------------------------------+
```

**Sidebar** (`--sidebar-width`, 264px at every window size, 12px side padding), in three parts:

1. Fixed top, 8px apart: the header (44px: the app mark and name on the left, also the home button, filling the width up to the tools, its name in a dark gray; tasks and reminders as 32px icon buttons on the right, each in the tone of its page's header icon (tasks violet, reminders amber; the reminders page holds what came due as well as what is to come): neutral at rest, tinted with the tone when its page is open, the count on the corner filled with the tone, and the name as a tooltip and as what a screen reader reads), the new note button, the search field and the list filter (a segmented control).
2. Scrolling list: the `NOTES` section header and the rows of notes and folders. A note's actions are in its right-click menu; rows have no buttons. Dragging a note onto another places it before or after it (an insertion line shows where) and switches the list to the custom order. In the custom order the unpinned folders share the root list with the folderless notes: a folder dragged onto a note goes before or after it, and notes and folders are numbered together (a folder without a place goes after everything); in the other orders the folders are below the notes. A double-click renames a note or a folder in place (the row becomes the field; Enter or leaving it saves, Escape cancels). Ctrl/Cmd+click selects notes or folders, never both (picking the other kind starts a new selection); right-click on the selection opens its menu, which shows only the actions that fit what is selected (notes: favorite, pin, duplicate, take out of folder; folders: pin; both: delete). Dragging a selected note moves the whole selection. Escape or a click on an empty part of the list clears it. Pinned folders sit above the notes, with a small gold pin. Pinned notes and folders cannot be dragged: the drag is refused and the row shakes (320ms, none with reduced motion); a dragged selection leaves its pinned notes in place. A folder opens and closes with a 200ms height and fade transition.
3. Fixed bottom: settings on the left, left-aligned with the list rows, and two icon buttons on the right: the archive and the note graph.

**Every screen in the panel** has the same structure:

- `.page-header`: an optional `.page-icon` (a 44px tile in the screen's tone: the overview, tasks, reminders, tags, the graph, the archive), the title (`.page-title`, 24/32 semibold) with a subtitle (`.page-subtitle`, 13/20, right under the title) or a meta line (`.page-meta`, 4px below) under it, and actions (`.page-actions`) on the right. Padding is 20px vertically and `--gutter` (32px) horizontally, with a divider below. A body with parts uses `.page-section`s, each under a `.page-section-label` (a section label with an optional count), 32px apart (the body's gap, so a hidden section leaves no space); a section with nothing in it is hidden.
- `.page-body`: scrolls, 24px top padding, `--gutter` on the other sides.

The viewer, the editor and every page (tasks, reminders, tags, graph, archive) use this header, so the title is in the same place on every screen. The editor's toolbar belongs to its header region: header, then toolbar, with no lines above or below it; its own soft tint (`--note-header`) sets it apart.

## 2. No borders

Components are separated by **surface tone, spacing and shadow**, never by an outline. Buttons, cards, fields, chips, menus and dialogs have no border, and neither does the window.

Lines (`--divider`, 1px) are allowed only in these places:

- **Region dividers inside the content panel**: below a page header (not around the editor toolbar), above the viewer's stats bar.
- **Note content**: table cells, blockquotes and horizontal rules.
- **Menus**: one divider before a destructive item (`.menu-divider`).
- **Transient feedback**: the dashed outline of a drop target while dragging (the root list shows "take out of the folder" only while a note from a folder is dragged), the insertion line when reordering folders, and the dashed outline of a selected image.

States that could be a border use something else:

| State                  | Shown with                                                            |
| ---------------------- | --------------------------------------------------------------------- |
| Hover                  | `--tint-hover` (or `--field-hover` on fields)                         |
| Keyboard focus         | `--focus-ring` (a box-shadow)                                         |
| Active / selected / on | `--accent-tint` background and `--accent-text`                        |
| Chosen segment / tab   | `--segment-active` (one neutral step darker than the track), semibold |
| Pinned / locked note   | yellow thumbtack (the default accent) / neutral lock                  |
| Selected (Ctrl+click)  | `--accent-tint-strong`                                                |
| Favorite note          | a red heart at the end of the row                                     |
| Unread notification    | an 8px accent dot before the title                                    |
| Selected color swatch  | `--swatch-ring`                                                       |

## 3. Surfaces

| Token                           | Use                                                               |
| ------------------------------- | ----------------------------------------------------------------- |
| `--chrome`                      | window background: titlebar and sidebar                           |
| `--surface`                     | the content panel                                                 |
| `--surface-raised`              | floating things: menus, popovers, dialogs, toasts (with a shadow) |
| `--card`                        | cards, the editor's properties panel, the settings tab column     |
| `--field`, `--field-hover`      | inputs, selects, secondary buttons, chips, counts                 |
| `--tint-hover`, `--tint-strong` | hover on transparent things; hover on tinted things               |
| `--accent-tint`                 | active, selected and "on" backgrounds                             |

Cards and fields are translucent tints, so they are always one step from whatever they sit on, in both themes. A field inside a card is still `--field`.

The dark theme is as vivid as the light one. A colored tint is written `color-mix(in srgb, var(--tone) calc(14% + var(--tint-lift)), transparent)`: `--tint-lift` is 0% in the light theme and 8% in the dark one (18% in the drawings), where a faint tint would be lost. A folder's or note's color is shown through `toneColor()` (`features/html.js`), never `safeColor()` alone: in the dark theme it lifts a dark color to a lightness that stands out, keeping its hue.

A note (the viewer and the editor) is on `--note-paper`, a neutral off white (#f7f7f8 in the light theme, no warm or yellow cast; its header gray `--note-paper-header` #efeff1) rather than pure white, which tires the eyes when reading and writing; inside them `--surface` and `--note-header` take these values. Everything else keeps the white page. In the dark theme a note is the page.

Shadows: `--panel-shadow` on the content panel, `--shadow-popover` on menus and toasts, `--shadow-modal` on dialogs. Nothing else has a shadow.

## 4. Spacing

Everything sits on a **4px grid** and uses the spacing tokens:

| Token        | px  | Typical use                                            |
| ------------ | --- | ------------------------------------------------------ |
| `--space-1`  | 4   | between icon buttons, inside chips, menu padding       |
| `--space-2`  | 8   | between buttons, icon to text, sidebar stack           |
| `--space-3`  | 12  | sidebar padding, row padding, between cards            |
| `--space-4`  | 16  | card padding, toolbar group gap                        |
| `--space-5`  | 20  | dialog body padding (vertical)                         |
| `--space-6`  | 24  | page header (vertical), dialog padding, between groups |
| `--space-8`  | 32  | the page gutter (`--gutter`)                           |
| `--space-12` | 48  | padding of a large empty state                         |

Rules:

- **Symmetric padding.** Top equals bottom and left equals right, unless something (a close button, a scrollbar) needs room on one side.
- **One edge per region.** Everything in a column starts at the same x. In the panel that is the gutter: title, toolbar, note text, cards and the stats bar. Inside a card, the title, the rows and the field text share one edge.
- **Equal rhythm.** Repeated items have equal heights and equal gaps: sidebar rows, menu items, setting rows, cards.
- **Highlighted neighbours never touch.** Rows, tabs, segments and menu items in a list are `--stack-gap` (2px) apart, so a hovered item stays separate from the active one.
- The only values off the grid are hairlines: 1px dividers, the 2px `--stack-gap`, and 2px insets (segmented control padding, toggle knob, insertion line).

## 5. Sizes

| Size           | Height | Used by                                                                   |
| -------------- | ------ | ------------------------------------------------------------------------- |
| `--control-xs` | 28     | segments, sidebar section controls, row actions                           |
| `--control-sm` | 32     | small buttons, selects, search, toolbar buttons, sidebar rows, menu items |
| `--control-md` | 36     | buttons, fields, header icon buttons, to-do rows                          |
| `--control-lg` | 44     | large buttons, export choices                                             |

Controls next to each other have the same height. Icon buttons are squares: `.btn-icon` 36, `.btn-icon-sm` 32, `.btn-icon-xs` 28. Icons are 13–14px in rows and buttons, 18px in the mood and weather lists.

## 6. Shape

| Token           | px  | Use                                                            |
| --------------- | --- | -------------------------------------------------------------- |
| `--radius-sm`   | 6   | things 24px or smaller: chips, segments, small buttons in rows |
| `--radius-md`   | 8   | controls: buttons, fields, selects, rows, menu items           |
| `--radius-lg`   | 12  | containers: the content panel, cards, menus, dialogs, toasts   |
| `--radius-full` | 999 | counts, toggles, swatches, the unread dot                      |

A container's inner items are rounded less than the container by its padding (a 12px menu with 4px padding holds 8px items; an 8px track with 2px padding holds 6px segments).

## 7. Type

| Role                       | Size / line height                  | Weight                               |
| -------------------------- | ----------------------------------- | ------------------------------------ |
| Page title                 | `--fs-3xl` 24 / 32                  | 600                                  |
| Dialog and settings title  | `--fs-xl` 18 / 32                   | 600                                  |
| Note text                  | `--fs-lg` 16 / 1.75                 | 400                                  |
| Body, rows, buttons        | `--fs-base` 14 / 20                 | 400 (500 on buttons and active rows) |
| Meta, menus, small buttons | `--fs-md` 13                        | 400                                  |
| Descriptions, chips, stats | `--fs-sm` 12 / 16                   | 400–500                              |
| Section labels, counts     | `--fs-xs` 11 / 16, uppercase labels | 600                                  |

Alignment moves the whole line: an aligned task keeps its box next to its text, and an aligned list item keeps its bullet or number with it.

Text colors: `--text-strong` for titles and `--text-primary` for text, neutral dark grays close to black but not black (`#2a2a2a`, `#363636` in the light theme; light grays in the dark one), `--text-secondary` for meta and descriptions, `--text-muted` for icons, hints and placeholders.

## 8. Color

- The accent (`--accent-color`) marks only: the active item, the primary action, "on" states (toggles, checkboxes) and focus. The chosen mood and weather are marked in their list with the field surface and a small muted check, not the accent. Text on an accent tint uses `--accent-text`.
- Red (`--error-color`) is only for destructive actions and errors.
- **Tones** give a kind of thing its own icon color, the same everywhere it appears. An element takes one with a `.tone-*` class (`rose`, `red`, `amber`, `green`, `teal`, `sky`, `blue`, `violet`, `slate`), which sets `--tone`; each theme has its own values.

| Thing                                  | Tone                                                                                                                                                                                                                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Favorite (sidebar heart, menu, viewer) | red                                                                                                                                                                                                                                                                             |
| Pin                                    | `--tone-gold`, the yellow of the default accent                                                                                                                                                                                                                                 |
| To-dos / notifications (page icon)     | blue / amber                                                                                                                                                                                                                                                                    |
| Settings tabs                          | a tile each: blue, rose, amber, slate, green, violet                                                                                                                                                                                                                            |
| Moods and weather                      | one distinct color per value (`--mood-*` and `--weather-*` in `01-base.css`, each set checked so no two look alike, for light and dark): always in the editor's lists (204px wide, 36px rows: the icon in its color, then the name), in the viewer, the calendar and the charts |

- A group of icons (toolbars) is never colored all at once: its icons are neutral and only the hovered one shows its tone. The mood and weather lists are the exception: each value is its own color, so their icons show it all the time.
- Other icons are neutral (`--text-muted` / `--text-secondary`), never the accent: lock, copy, edit and the sidebar tools among them. A tone is only for a state that must stand out (favorite, pin) or a choice that is its own thing (mood, weather, settings tabs).
- Folder colors are the user's; they color only the folder icon. A new folder gets a color from one family of tones (`folder-palette.js`): 16 hues in even steps around the wheel from the default accent's amber, all at the same OKLCH lightness (0.70) and colorfulness (0.14, less where the screen cannot show it), so they go together and read on both themes. It takes the hue farthest from the folders' colors now, so folders made one after another are easy to tell apart (amber, blue, green, pink, olive, cyan…); once all are used, the least used.

## 9. Components

**Buttons** (`08-buttons.css`)

| Class                       | Look                       | Use                                       |
| --------------------------- | -------------------------- | ----------------------------------------- |
| `.btn-primary`              | accent fill, white text    | the main action of a view or dialog (one) |
| `.btn-tinted`               | accent tint, accent text   | actions repeated in lists, row actions    |
| `.btn-tinted.btn-success`   | green tint, green text     | finishing something (a reminder done)     |
| `.btn-secondary`            | `--field` fill             | cancel, close and neutral actions         |
| `.btn-outline`              | transparent, tint on hover | low-emphasis actions                      |
| `.btn-danger`               | red fill                   | confirming a destructive action           |
| `.btn-outline.btn-danger`   | red tint, red text         | starting a destructive action             |
| `.btn-icon` (+ `-sm`/`-xs`) | transparent square         | toolbars, headers, row actions            |

Actions use the accent: a form's add or set button is `.btn-primary`. On a list item each kind of action has its own look, so buttons side by side never look alike: opening the item is `.btn-secondary`, its main action (mark as read) `.btn-tinted`, finishing it `.btn-tinted.btn-success`, deleting it `.btn-outline.btn-danger`. `.btn-secondary` is otherwise for cancelling, closing and other neutral choices. Hover changes color only; nothing moves, scales or glows.

**Fields** (`.form-input`, 36px; `.form-input-sm`, 32px), **selects** (`.select-small`, the custom `.custom-select`), the **toggle** (36×20), **chips** (`.chip`, 24px, neutral), **counts** (`.nav-count`, 20px pill; accent when unread) and the **segmented control** (`.segmented` / `.segment`) are in `12-controls.css`.

**Menus**: every popup list is a `.menu` (`--surface-raised`, `--radius-lg`, 4px padding, `--shadow-popover`) with 32px items (`.menu-item`) 2px apart. Item icons take their action's tone. A destructive item is `.menu-item-danger`, last, after a `.menu-divider`; the chosen item uses `--accent-text`. Items that do not apply are hidden with the `hidden` attribute, which always wins over display rules. The note and folder context menus (right-click, kept inside the window) are compact: 28px items with 12px text. Sort, the toolbar selects and the emoji panel all use it. Every menu and panel closes on a click outside it.

**Dialogs** (`09-modals.css`): `.modal-header` (title + `.modal-close`), `.modal-body`, `.modal-footer` with the buttons on the right, primary last. 24px around, 20px between the parts. Widths: `.modal-sm` 400, default 480. Titles have no icons.

**Confirmation** (`confirm.js`, `26-confirm.css`, 440px): a sibling of the lock pages, everything on one axis under a light of the thing's color: its icon (up to six for several things, the light then holds all their colors), its name with a pen line, one sentence of what will happen, the choices as two words side by side (the chosen one underlined with a pen, the arrows change it), a 48px button that names the act ("Notu sil", never "Onayla") and "Vazgeç" under it. The sentence and the button change with the choice, and nothing moves. What cannot be undone turns the button red, says so, and starts with the focus on "Vazgeç"; deleting all content and resetting the app need the button held for a second. A row that goes is struck out with a red pen in the list. `showConfirm({ name, signs, say, go, hard, picks, stay, hold, rows }, callback)`.

**Folder color** (`folder-color.js`, `27-folder-color.css`, 440px): a sibling of the confirmation. The folder's icon and name with the pen line, a sentence that says which other folders have this color, three words (colors, another color, icon) over parts of the same height, "Save" and "Cancel". A color another folder uses carries that folder's name in handwriting instead of its own. Every choice shows at once on the folder's rows, which stay lit in the list, and on the page behind; only "Save" keeps it.

**A picture shown large** (`picture-view.js`, `28-picture-view.css`): from a note or the gallery. The page grows pale, the note's color falls from the top, and the picture grows out of its own place and goes back into it. Under it, on the same axis, the note's title with the pen line (back to the note, or from the gallery into it) and which of the pictures it is. Arrow keys, Home and End change the picture; the wheel, a double click, + and - zoom, 0 fits; Ctrl+C copies, Ctrl+S saves. Over a zoomed picture the controls have a ground of their own and fade when the mouse rests. A small picture is enlarged at most three times.

**Cards** (`17-screens.css`): `.card` for grouped content (a to-do section), `.list-card` for an item with actions (a reminder, a notification): text on the left, buttons on the right, wrapping below on narrow windows. 16px padding, 12px apart.

**Section labels** (`.section-label`, `.panel-label`): 11px uppercase, `--text-muted`, 8px above their content. Used for the sidebar's notes header, the editor's properties panel and the settings groups.

**Settings** (`13-settings.css`, `settings-page.js`): a full page beside the rail, not a dialog. One long page holds every group; the contents list on the left scrolls to a group and follows the scroll, its current name underlined with the pen. A group is a title with the pen's line and sections with a handwritten label; a section is `.setting-item` rows without cards (label and description on the left, control on the right), dropdowns first, then switches. The search at the top leaves only the matching rows, marks the words found with the highlighter, gives the count in handwriting (the contents list too, per group) and names a choice found inside a dropdown. Ctrl+F goes to the search; Escape closes an open list, then clears the search, then closes the page. About starts with the app's mark (64px), name and version, then the state of the updates on a `--field` card with its one button, then links that open in the browser.

**Empty pages** (`emptyPage` in `ui.js`, `.empty-state`): the same on every page (tasks, routines, reminders, gallery, note graph, tags, archive, trash, year summary) and without color: in the middle of the page the page's own icon at 64px in gray, a 19px title, what the page is for in at most 420px, and one or two `.btn-secondary` buttons: a way to start, or back to the notes (archive, trash). `[]` and `[[` in the text show as keys.

**Overview** (`07-note-screens.css`, the home page, also when there are no notes yet): `.stat-tile`s (an icon in its own tone: notes blue, days green, streak amber, longest streak violet, words of the last 30 days rose; the icon beside a 24/32 number, a 12px label on one line under both, 12px padding top and bottom; no chart for a single number), then the `.calendar-card` beside the words per month, and under them the mood and weather cards; both rows split in the middle, so the cards line up, and every gap is 16px. The calendar grows with the window in both directions (half the width, `minmax(400px, 1.4fr)` tall, the mood and weather row at least 240px), so its days stay near square. The overview fills the page and does not scroll: a card's size comes from the layout, never from its data, and what does not fit scrolls inside it (the calendar's weeks share its height; a chosen day's notes scroll with the card). A tall enough window fits it all; a shorter one scrolls the page once the cards are at their smallest (a 656px card area), never squeezing them. The smallest window is 960×720 (`MIN_SIZE` in `window.js`, at most the screen's work area); under 1160px the page margins are 20px and the editor's toolbar groups 8px apart (the sidebar keeps its 264px), so the toolbar stays on one line down to about 1100px and then takes a second line; and below 1150px the cards stack at 300px each. The overview's cards have 20px padding (the calendar 16px top and bottom). Calendar days are rounded (10px) 44px+ tiles 4px apart: the number with the day's 16px mood icon beside it (side by side, 5px apart: stacked they crowded the tile) in the mood's color on a 12% tint of it (a day with notes but no mood an accent dot); today is a see-through accent (`--accent-color` at 22%, its number in `--accent-text`, its mood in the mood's color); a day picked by hand, today too, is filled with `--accent-color` at 90% (its number and mood in `--text-on-accent`) and never faded; days of the months around are at 40% without tints. A chosen day's notes show in the words card in place of the chart (the day as its title, the notes scrolling inside the card); choosing the day again brings the chart back. With a day chosen, the mood and weather cards count that day's notes only, their headers giving the date in `--accent-text` with the count. Mood and weather are two columns of tiles under a header with the title and the number of notes: each tile a 32px square of the value's color at 14% with its icon, the name (13/500) with the count and share in `--text-muted`, and a 6px bar in the value's color (the icon and name say which it is, so the color is never alone). The words per month are an area chart (`.area-chart`, SVG, drawn again when the card changes size): the last 12 months as a 2px monotone line in `--accent-color` (it never dips below zero) over a fill of the accent fading from 32% to nothing, a dashed `--divider` grid of four round steps with its values on the left and a solid baseline, the months below (the current one in `--accent-text`), a hollow point on each month with words and the current month's point filled (no numbers on the chart: a month's words show on hover); the header gives the 12 months' total. The grid and months are drawn with no words too, so the card is never empty. Hovering a month shows a dashed guide, a point and a tip (`--surface-raised`, the month and its words; under the point when it is near the top); every bar and column has a tooltip with its exact value.

**This week** (the overview's right panel, `.week-card`): the week as mountains, three ridges with a peak over each day, the sun (at night the moon) over the best one. Their colors follow the time of day at the greeting's hours (`dayPart()`, `data-part` on the card): from 5 a blue morning, from 12 green hills under a blue sky, from 18 a rose sunset, from 22 a navy night with a few stars. The dark theme takes dimmer day colors and the same night. Under the panel's title one small line gives the new notes and the words a day; nothing is written under the picture. The chips and the reminders' days are `--field`, so the color stays in the picture, the folders and the moods' icons.

**Rail** (`04-navigation.css`): 38×36px items 2px apart, parted by short `.rail-sep` lines into three groups: the overview and notes; tasks, routines, reminders and the calendar; the gallery, graph, tags, archive and deleted notes. A quick note and the settings stay at the bottom.

**Empty note list**: with no notes yet, a muted "No notes yet" and a tinted "Write your first note" button; with notes but none matching the search or filters, a muted "No matching notes".

**Routine days** (`.routine-day`): a done day is a tick on the full tone, a missed one only a 7px gray dot, so the eye goes to what was done.

**Reading page's side panel** (`note-side.js`): section titles 12px semibold in `--text-strong`, sections 28px apart without lines. A linked note shows its own icon (a page for the plain dot) in its own or its folder's color; a small muted arrow at the end marks a note that links here. Tags are `--field`.

**Focus mode** (editor, the expand button with the view tools): only the title and the text; the sidebar, the formatting toolbar and the side panel are hidden, the text is a 760px column in the middle and the header lines up with it. Escape or the button leaves it, and so does leaving the editor.

**Year in review** (the overview's "Year in review" button; its own page with a back button, the previous/next year and "Save as image"): one card, at most 720px wide and in the middle of the page both ways (a shorter window scrolls it from its top) on `--surface` with a hairline ring: one title row: the app's mark (40px), "Capnote" in `--text-strong`, an 8px round dot in `--text-muted`, then the year in `--accent-text` (both 36/700), three figures on `--card` (notes, words, days written) with toned icons, the months as twelve columns in a light accent (the most written one in the full accent, its name in the accent text), then two-column facts on `--card`, each with an icon on its tone's tint: the most frequent mood, the longest streak with its dates, the most used tag (one, with the number of its notes), the longest note. Saving captures the card as shown, with the page header out of the way for the moment.
Under the figures, the writing calendar: a heat map with a square per day of the year (the weeks as columns, Monday to Sunday, 3px apart, 2px corners), in the accent at 28%, 50%, 75% and 100% for the words written against the year's busiest day, a day without writing `--field`; month names above, Mon / Wed / Fri on the left, the busiest day and a Less–More legend below, and each square's day, notes and words in its tooltip.

**Note links** (`a.note-link`): the chip of the "Linked notes" bar at the same size (24px, 12px text, a note icon and the title, `--radius-sm`) in the accent (`--accent-tint`, `--accent-text`) instead of gray; a link to a deleted note is `--field` with muted, crossed-out text. "Notes that link here" is a fixed bar between the note and its numbers (a divider above, the muted label "Linked notes:" with a link icon, then `.chip.backlink` buttons that scroll sideways); it shows only when another note links here.

**A new table** (`.table-picker`, `table-picker.js`): Insert → Table, or "/table", opens a 262px menu of 6 × 8 squares under the button or the caret's line, without darkening the page. The pointer or the arrow keys mark the size (named over the squares), the heading row in the full accent and the rest at 30%; a click or Enter puts the table in the note, Esc closes it. A switch under the squares turns the heading row off.

**The "/" menu** (`.slash-menu`, `slash-menu.js`): "/" typed at the start of a line (a paragraph, a heading, a list item, a task, a quote, a cell; not in code or a link) opens a 240px menu under the caret, scrolling past about nine items: text and the three headings, the task, bulleted and numbered lists, quote, divider, table, code block, note link (it types "[[" and the note suggestions open), image, date and time, each a 16px icon in `--text-secondary` and its name. Typing on narrows it (by the name, then by English words such as "h2" or "todo"); the arrows move, Enter, Tab or a click put the command in place of "/…" (an emptied line keeps its `<br>`), Escape closes it for that "/". A "/" in the middle of a line, or one followed by more than three letters that match nothing, stays plain text.

**Menus with a title** (`.props-pop-title`, 12.5px semibold in `--text-muted`): the insert menu has two parts, "Insert" and "Apply to text", with a divider between them; the "[[" menu marks the typed letters in each title and names the note's folder at its right, its icon in the note's color; the priority menu names the levels alone (Urgent, High, Medium, then none after a divider) with a check on the chosen one.

**Setting a password** (`#lockModal`, `.lock-field`): plain 40px fields, each under its name; what is wrong shows in red beside the name, a check in the second field when both are the same, and an eye shows both passwords. "Lock" is a written button, pale until it can lock. The window that asks a password keeps the line of dots.

**System settings** are in three sections (starting and closing, working with Windows, performance); a shortcut in a description is shown as keys.

**Attached files** (`note-files.js`): the reading page lists them only in its side panel, with no strip under the note; the editor, which has no side panel, keeps its strip at the foot.

**Adding a tag** (`tag-suggest.js`): the field starts with "#". Under it a menu lists the tags in use with their note counts, narrowed while typing, and a last row that creates the typed tag. Enter alone adds what was typed; the arrow keys choose a row.

**Appearance and sound settings**: the three themes are 84px pictures in one row. In the reminder sound menu each of the app's own sounds has a small play button, which plays it without choosing it or closing the menu.

**Import window** (`backup.js`, `.import-*`): the backup's date, each kind it holds with its count, then the two ways as rows with a check: keep and merge (the default), or replace.

**Find and replace** (`find-replace.js`, `css/19-find.css`): Ctrl+F in an open note (viewer or editor) opens the search in the note's header, over the title and in the place of its date (48px), so nothing moves. The words are written on a pen line in the note's color (its own, else its folder's, else the accent; `--find-tone`), with no box around them. The line is the note from its start to its end: every match is a small stroke of the highlighter on it, the current one larger, and a click goes to the nearest. At its right, the count in handwriting ("3 / 12", "Not in this note" in `--error-color`), "Aa" for matching case (underlined while on; when only the case keeps the matches away, a button says how many there are without it), previous, next and close. The arrow before the line, or Ctrl+H, adds a second row (44px, the title goes down by it): the replacement on its own line, Replace and Replace all (off while nothing can be replaced; a note being read opens for editing). In the text the matches are strokes of the highlighter on an SVG layer over it, joined to it with `multiply` (dark theme: `screen`), never a change to the note's HTML; the current one is darker, has a pen line under it and is scrolled into view. In a plain text note the current match is the text area's selection. Replace all says how many it changed, with Undo beside it, and underlines the new words. A match never runs from one line into the next. Without match case the search is case-insensitive in the UI language, and the four Turkish i's are one letter. Enter / Shift+Enter and F3 / Shift+F3 move between matches, Enter in the replacement replaces (Ctrl+Alt+Enter replaces all), Escape closes, from the note too. A replacement is one undo step. The search follows the note on screen and closes when no note is shown. Elsewhere Ctrl+F (and always Ctrl+Shift+F) searches the notes.

**Note map** (`note-minimap.js`, `css/20-minimap.css`; the Appearance setting "Note map", off at first): a 96px column at the right edge of the open note's scrolling text (in the viewer, the editor and a plain text note), with a 1px `--divider` line on its left. It holds the note itself drawn small (a copy of the viewer's or the editor's content at the scale that fits 96px, so headings, lists and images keep their shape; a plain text note's text) and a box over the part on screen (`--text-primary` at 8%, 13% on hover). A click moves the note there, dragging scrolls it, the wheel over it scrolls the note; a note longer than the column scrolls the map along. The text keeps 104px free at its right for it; the find bar sits left of it. It follows the note on screen and what is typed (redrawn 200ms after the last change).

**Note history** (the viewer's history button): a timeline, the newest first. Each row has a 12px dot on a 2px `--divider` line through the rows, the version's date (13/500 `--text-strong`) with its title under it (12px `--text-muted`, cut with an ellipsis; not its text) and View on the right; the current version has an accent dot with an accent-tint halo and an accent title, the creation a hollow dot; a version whose text was not kept (an older edit) is not listed. View closes the dialog and shows that version in the note itself under an accent-tint banner (a 32px accent square with the history icon, "You are looking at an earlier version" and its date, then History, Current version and the primary Restore this version); the note's own actions are hidden meanwhile. Escape, Current version or another note leaves the preview.

**Tags page**: `.tag-chip` (32px, name, a count pill; the chosen tag in the accent tint) in a wrapping cloud, then the chosen tag's notes as whole-card buttons. The tag the list is filtered by shows under the list filter as a removable `.tag-filter-chip`.

**Reminders page's bell** (`reminders-bell.js`): under a soft light in the notes' colors a pen-drawn bell in the nearest reminder's color, and the next reminders (as many as fit in one line, six at most) each behind an arc of its sound: the name by hand in the note's color, the nearest the largest, the time left under it. A click opens the reminder in the list. The bell swings once when it is drawn.

**Tasks, archive and deleted notes pages** use the routines page's surfaces, colors and cards, each with a drawing of its own at the top (`.page-band`, never the same layout twice). _Tasks_ (`task-pencil.js`): the open tasks' figure, a line by hand, and one pencil line across the page in the accent as far as the tasks are done; the pencil moves on with each. Under it a card per note, the newest note first and the tasks without a note last (as in the overview), the cards in two columns (one under 600px): icon, name, folder and reminder, "1/4" and the arrow, and below them its tasks. _Archive_ (`note-shelf.js`): under a soft light in the folders' colors their names by hand, larger the more is in them, each underlined with one stroke per note in the note's own color; a click shows only its notes, again all. _Deleted notes_: the last 14 names by hand, crossed out with a pen in the note's color and paler with age; under the pointer the line is taken back, a click reads the note. Both pages tint each card with its note's color; a note with neither a color nor a folder is in the accent there. The archive's and the deleted notes' lists have column names and cards 60px high, and are searched from a `.page-search` field in the page header. An archived note open in the viewer shows an "Archived" `.chip` in its meta line, and "Archive" in its menu turns into "Unarchive".

**Automatic backups** (Settings > Data): a `.settings-section-desc` line under the section label (12px, secondary text), then one `.setting-item` per backup in a `.settings-group`: the day (or "Before the last restore") as the label, "as at the start of the day" and the note and folder counts below, and a tinted "Restore" button. Restoring asks first and reloads the app on the restored data.

**Split button**: "New note" and its template button are one accent control at the small size (32px): one surface with the outer corners rounded, a 1px line of `--text-on-accent` at 35% between the halves (8px short of the edges), each half darkening on its own on hover; the 36px arrow half turns its chevron up while the templates menu is open.

**Template menu** (`#templateMenu`, under the split button): the blank note and the four built-in templates (journal, meeting notes, weekly plan, book notes), each with its icon in its own tone; then, after a divider, the user's own templates (a note saved with "Save as template" in its menu, kept in the `templates` collection, sorted by name), each with an accent `fa-shapes` icon and a small delete button that shows with the pointer on the row. A template keeps the note's text, look and tags; its tasks start unticked and get new ids in each note made from it. A locked note cannot be saved as one (templates are not encrypted). Templates go into backups with the notes and keep their images when unused uploads are cleaned up.

**Saving** (as in Apple Notes): a note saves itself 2 seconds after the last change, and at once when the editor is left and before the app quits or installs an update (the main process waits up to 1.5s for the page). There is no Save, Cancel or Done button, no saving status and no setting to turn it off. The editor's header holds only its view tools: reading view (back to the note as it is read; Escape does the same), the side panel and focus mode. A new note left empty goes when it is left. Outside the editor (`.note-viewer`) no text is selected: a double-click opens the editor with the caret there, a click on a task ticks it; text is selected and copied in the editor (a lock page's password field still selects).

**Moving the window**: besides the titlebar, by the empty parts of the sidebar's top and bottom, the note list's header and every page header (`-webkit-app-region: drag`, with what is clicked in them `no-drag`). A note being read and the space under the note list move it too, but not as drag areas (those take every mouse event: scrolling, clicks, double-clicks, right-clicks, dropping notes): there a press and a move of 4px start a move the main process follows with the cursor (`window-drag.js`), and a press without moving is an ordinary click. Not from links, tasks, buttons, images, code, tables or note and folder rows, and never in the editor.

**The note's own accent** (a setting, off by default): inside the open note, read or edited, the accent is the note's color, or its folder's; a note with neither keeps the app's. `.has-note-accent` derives the accent's tints again from the `--accent-color` set on it.

**Viewer header path**: the folders the note is in, each a tag in its color that shows the folder, open, in the notes list ("Notes", to the overview, for a note in no folder), then the note's own title, not a button.

**Viewer header actions**: favorite, edit and delete as icon buttons, then a "⋯" button whose menu holds the others with their names (duplicate, history, export, archive; a file note has none, and then no "⋯"). The menu opens under the button, aligned to its right edge; a click there gives no item the focus, Enter or Space does.

**Drop-down lists** (`select-menus.js`): a setting's `<select>` stays hidden as its value; its button looks as the field did and opens a menu like the app's others, above the dialog, the chosen item ticked in the accent; a choice fires the `<select>`'s change. Arrows, Home, End, Enter and Escape work in it (Escape closes the list, not the dialog).

**Reminder form** (editor side panel): two field-style buttons side by side, the day ("Thu 5 March", or a muted "Date") and the time ("18:30", or a muted "Time", as wide as its text), each opening its own picker; then "Repeat" as a small `.segmented`, the weekdays as seven round toggles (the chosen ones `--accent-color`) and a full-width primary button. Nothing is filled in by itself: the day, the hour and the minute are each chosen by hand; setting a reminder with a part missing shows a warning naming it and rings the missing button red with a short shake. The note's reminders are cards: an accent-tinted icon (a bell, or arrows when it repeats), the day in bold and the time and repeat in muted text.

**Date picker** (`.date-picker`) and **time picker** (`.time-picker`): popovers under their button (above it when there is no room), their right edge on the button's; one open at a time, closed by a click outside, Escape and scrolling the panel. The date picker: the month and year with previous/next buttons and a Monday-first month of 28px round days (today in bold `--accent-text`, the chosen day `--accent-color`, days before today faded and disabled); choosing a day closes it. The time picker: hour and minute columns (5-minute steps) under small labels, five options tall and scrolling without a bar; nothing is marked until chosen, the chosen one is `--accent-color` and on opening sits in the middle (with nothing chosen, the next hour at :00); on today the times already past are faded and disabled; then a full-width Done button.

**Checkboxes** (every one except the settings switches and the weekday toggles): 16px, a 1.5px border in the text color at 28% (not the browser's black), 4px corners; ticked, filled with `--accent-color` with a white tick.

**App name** (sidebar, next to the icon): `--text-primary` mixed with 25% of `--text-secondary` at weight 700, a dark gray close to black but not black (a light gray in the dark theme).

**Note header** (viewer and editor): the title, the date and the actions sit on the page (`--surface`). In the dark theme always, and in the light one with the sidebar hidden (one note on its own), the header and the editor's toolbar are `--note-header`, a neutral gray a shade off the page: `#222` in the dark theme, `#f7f7f7` in the light one.

**A note's icon and color** (`note-look.js`): a 264px box beside the note's row, opened from its right-click menu: eight colors (the first none) and eighteen usual icons, the chosen icon in the note's color; "All icons and colors" opens the rest in place. A choice is on the note at once, with no Save; a click elsewhere or Escape closes the box.

**Color menu** (the "A" button of the editor's bar and the quick note's): one menu for both colors, 316px wide: "Text", a row of eight letters in the colors (the first has none), "Highlight", a row of eight letters gone over with them, each with the ones picked by hand last under it, then a picker for any other text color and any other highlight. The button's letter stands on the highlight at the caret, its bar in the text color.

**Editor header**: the editor's bar (48px, the reading view's place) holds the formatting toolbar in its middle and the view controls at its right. The bar has no color of its own. The tools are thin line icons (`.tool-icon`, `29-tool-icons.css`, shared with the "/" menu and the quick note's bar over selected words) and letters (`.tool-letter`), 28x32px, side by side in groups with a thin line between them: the headings H1 to H6, bold to strikethrough, the colors, alignment and the lists, then an image, a file, a link and the Insert menu. Under the pointer a tool takes a neutral `--field-hover`; what the caret has (style, heading, list, link) is in the note's color with a pen line under it, never in a filled box. The tools stay on one line: under 906px of bar the headings fold into a menu, under 801px the lists do too and the image, the file and the link move into Insert (`.tool-fold`, `.tool-wide`, `.tool-narrow`, container queries).

**Sidebar footer**: Settings fills the row; the archive and the note graph (pages, not list filters) sit beside it as 36px icon buttons in `--text-muted`, an accent tint while their page is open.

**App icon** (`assets/icons/source/capnote.svg`, rendered by `npm run icons`): a white N drawn as one 22px rounded line with a text caret beside it (the default accent `#F59E0B`), on a near-black rounded tile (`#27272A` to `#09090B`, 56px radius on 224). Every size the system shows (window, taskbar, tray on Windows, installer, `.ico` 16–256px) and the app's own mark (the sidebar's 28px brand, the quick note, the year summary) are drawn from it. The macOS menu bar icon (`tray-template.svg`) is the N and the caret in black, without the tile.

**Toast** (`showNotification`, `10-toasts.css`): `--surface-raised`, bottom center, its icon on a 30px square of its kind's color (a tick, an exclamation mark, a cross, an i). A notice (`meta.notice`, `is-notice`) is larger, with a title, a line under it and one button, and stays 8 seconds instead of 3: a routine's turn (its own icon and color, Done), a reminder (the note's title and when it was due, Open note), a note deleted or moved into or out of the archive (its title, Undo; a deleted folder has no undo), and an update that is ready (Restart).

**File note** (a text file opened with "Edit with Capnote": Markdown, HTML, and some 80 plain-text kinds such as XML, JSON, scripts, settings, logs and source code, which show as plain text; its title is the file's name and cannot be changed, its text is written in the notes' font with no hint while empty, and saving writes the file in place, so it stays the same file and keeps its place on the desktop): in the list, the file's kind as its icon (Markdown, code for HTML, a plain page for text) and its path in the tooltip; in the viewer a chip with the file's name after the date (a click shows the file in its folder). It is edited as the file's plain text in the text editor, with no rich text toolbar; it shows as Markdown, as its HTML page's body (cleaned), or as plain text keeping its spaces and line breaks.

**Lock pages** (`lock-page.js`, `24-lock-page.css`): the page of a locked note or folder keeps its bar; its name stands right over the line for the password, the whole group in the exact middle of the page. It comes in from the middle, and once opened the name goes to its place at the top of the page. The line is an empty one with a blinking caret, a 12px dot for each character in the note's color, a round 52px button under it (pale until something is written) and "This note is locked." with a link to the hint. A wrong password is struck out in red and the hint shows in handwriting; the next key starts afresh. The right one sends the dots to the first words of the note (of a folder: to its notes' marks in the list, where it opens; the page that was on screen before comes back). The password is never shown. The window that asks one (`#passwordModal`, 420px: taking a lock off, deleting a locked note) has the same line, wrong state and hint under the name of the note or folder and a title with a pen line, and stays open until the password is right. The window that sets one (`#lockModal`, 460px) has the same lines: the second waits with as many pale dots as the first has, a different character turns red, and an optional hint (kept in the clear, so it may not contain the password).

**Quick note window** (`quick-note.html`, `css/quick-note.css`): 392×500 (lower on a low screen), frameless and always on top in the bottom right corner of the screen. One plain sheet, like letter paper (`--surface`; #222227 in the dark, where the folder's color is lighter in words and drawings): the date in the drag bar, with open in the app and close; a large title with a pen line under it that follows its last line; the text without borders, in the note's own editor (`js/quick-editor.js` runs the app's editor features there: formatting while typing, tasks, lists, quotes, tables, code, handwriting, the "/" menu, undo; note links, images and files are left to the app). Selected words get a small bar over them: bold, italic, underline, strike, the color menu, handwriting, highlighter and ring. At the foot the folder's name in large handwriting, underlined in its color, opens a menu of the folders (names by hand, the chosen one underlined); a dashed route with a loop goes from it to a round send button with a paper plane, faded while the note is empty, and sent, the plane flies it to the name. The small + beside the name adds a handwritten sentence for the reminder over the foot; its colored, underlined words (day, time) are the controls, a clicked one opens its choices inside the sentence, and "never" takes it away. No folder and no reminder by default; archived and locked folders are not offered. It takes the app's theme, accent and language, and its automatic formatting setting.

**Tray menu** (`src/main/tray.js`): Electron's own menu (its look cannot be styled; a custom one was tried and dropped, see the local TODO notes). On Windows: a dimmed title row with the app's 16px mark and "Capnote", Show or Hide (whichever applies now; the menu is made again when the window is shown, hidden or minimized), New Note, Quick Note with its shortcut shown when it is on, Recent notes (the 5 last edited, newest first, titles cut at 40 characters; never a locked or archived note) as a submenu, Notifications, Settings, Quit. Every row has the app's Font Awesome icon in a gray of the theme (`assets/icons/menu`, made by `npm run icons`, light and dark, 16px and @2x), and the menu follows the app's theme (`nativeTheme`). The page reports the theme and the recent notes when they change.

**Note graph** (`note-graph.js`, `graph-layout.js`, `17-screens.css`): the map fills the page under the header. Each folder's notes stand together on a soft wash of the folder's color (two layers at 9%, 12% in the dark) with its name in handwriting, which opens the folder; notes without a folder are one group in a warm gray. A dot grows with its links (4.5px to 17px, a note without links pale); links are 1.9px pen strokes with a small bow, in the folder's color or from one color to the other. Labels are 12px with a halo and never meet: the most linked notes choose first, zooming in brings out more. A handwritten sentence at the top tells what is under the pointer. Pointing at a note fades the others to 20%; a click shows it in a 300px panel at the right (folder, title, text, linked notes, "Open the note"), a double click opens it, Escape puts the panel away. With many notes the map is larger than the page and starts zoomed out. The layout uses nothing random, so the same notes give the same map. With no links the page shows two folders' notes and the link to be made.

**First start** (`first-start.js`, `25-first-start.css`): a page over the whole window while there is no name. The greeting of the overview, 46–70px, with the name written by hand on a pen line and a pen at its end; the photo under it. Then the accent (five pens, the chosen one pulled out), the theme and the language, beside the real app drawn small: the name flies into its greeting, every choice shows at once, and "Get started" grows the small app until it is the window. The app's shortcuts wait until then. It opens the overview; a handwritten line points at the welcome note in the list.

## 10. Checking a change

- `npm test` for behaviour, `npm run test:visual` for every screen in both themes (compare with `tests/visual/accepted`, accept with `--accept` once reviewed).
- Look at light and dark mode. A change that only works in one theme is not done.
- Check that new UI uses existing components and tokens; a new component is added here first.
