// Constants shared by the renderer modules

export const DEFAULT_ACCENT = '#f59e0b';

// Version of the stored data layout; backups record it so newer files are not misread
export const SCHEMA_VERSION = 2;

// How many notes and folders can be pinned at once, together
export const MAX_PINNED_NOTES = 8;

export const DEFAULT_SETTINGS = {
  language: 'tr',
  // The user's name and round photo (a small data URL; none: the name's first letter) at the top
  // left of the window; asked for on the first start
  profileName: '',
  profileAvatar: null,
  darkMode: false,
  // The theme follows the system's light or dark setting (darkMode is kept for when it stops)
  followSystemTheme: false,
  accentColor: null,
  syncFolderAccent: false,
  // A note's light at its top in its folder's color (on by default)
  folderGlow: true,
  // The accent inside a note is the note's own color, or its folder's
  noteAccent: false,
  // A tighter note list: smaller rows, a folder tree with arrows and lines
  compactList: false,
  // A small picture of the whole note at the right of its text, to see and move through it
  noteMinimap: false,
  // The total and the average beside a table of amounts in a note being read
  tableTotals: false,
  // The open note's side panel (its headings, files, links and facts), opened from its top bar
  noteSidePanel: true,
  folderColorsBackup: null,
  noteSort: 'date-desc',
  // Line shortcuts while typing: "- " a bulleted list, "1. " a numbered one, "[] " a task...
  autoFormat: true,
  onNoteDelete: 'lastNote',
  // When an opened locked note locks again: 'leave' (another note opens) or 'quit' (the app closes)
  relockOn: 'leave',
  // Opened locks close after this many minutes with no input on the computer (0: never), and when
  // the screen locks
  idleLockMinutes: 5,
  // Locked notes and folders show no title: their titles are encrypted too
  hideLockedTitles: false,
  // Locked notes' moods and weather count in the overview's spreads and calendar
  lockedMoodInOverview: true,
  // What opens when the app starts: lastNote, home, newNote, todos or notifications
  startupPage: 'lastNote',
  nativeNotifications: true,
  // The sound a reminder makes: one of Capnote's own (sounds.js), 'system' or 'none'
  reminderSound: 'capnote',
  editorSidebarVisible: true,
  closeToTray: true,
  // Ctrl+Alt+N anywhere in the system opens a new note
  quickNoteShortcut: true,
  // "Edit with Capnote" in the right-click menu of .md, .txt and .html files (Windows)
  fileContextMenu: true,
  // Drawing with the graphics card; off uses a little less memory (applies after a restart)
  hardwareAcceleration: true,
  lastViewedNoteId: null,
};

// Settings that are not portable between installations and stay out of backups
export const LOCAL_ONLY_SETTINGS = ['folderColorsBackup', 'lastViewedNoteId'];

// Older versions kept every setting in its own localStorage key with mixed formats
export const LEGACY_SETTING_KEYS = [
  'app-language',
  'darkMode',
  'accentColor',
  'syncFolderAccent',
  'folderColorsBackup',
  'maxPinnedNotes',
  'settings.autoSave',
  'settings.confirmDelete',
  'settings.onNoteDelete',
  'settings.nativeNotifications',
  'editorSidebarVisible',
  'last-viewed-note',
  'capnote-settings',
];

// Data is stored by the main process; older versions kept it in localStorage
export const LEGACY_STORAGE_KEYS = {
  notes: 'capnote-notes',
  folders: 'capnote-folders',
  reminders: 'capnote-reminders',
  notifications: 'capnote-notifications',
  todos: 'capnote-todo-sections',
};

// Edits within a few minutes of each other (autosave) collapse into one entry
export const HISTORY_MERGE_MS = 10 * 60 * 1000;

export const HISTORY_LIMIT = 100;
// How many of the latest history entries keep the note's text from before that edit, so it can be
// seen and restored; older entries keep only their time
export const HISTORY_VERSIONS = 30;
