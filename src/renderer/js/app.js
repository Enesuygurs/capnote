// Capnote renderer: the application class. Feature methods live in ./features and are mixed in below.

import { applyFeatures } from './mixin.js';
import { HtmlFeature } from './features/html.js';
import { StorageFeature } from './features/storage.js';
import { SettingsFeature } from './features/settings.js';
import { LockFeature } from './features/lock.js';
import { NotesFeature } from './features/notes.js';
import { ScreensFeature } from './features/screens.js';
import { ViewerFeature } from './features/viewer.js';
import { EditorFeature } from './features/editor.js';
import { EditorFormattingFeature } from './features/editor-formatting.js';
import { EditorInsertFeature } from './features/editor-insert.js';
import { PreviewsFeature } from './features/previews.js';
import { NoteListFeature } from './features/note-list.js';
import { FoldersFeature } from './features/folders.js';
import { RemindersFeature } from './features/reminders.js';
import { ReminderFormFeature } from './features/reminder-form.js';
import { NotePropsFeature } from './features/note-props.js';
import { ProfileFeature } from './features/profile.js';
import { RailFeature } from './features/rail.js';
import { DeletedNotesFeature } from './features/deleted-notes.js';
import { GalleryFeature } from './features/gallery.js';
import { CalendarPageFeature } from './features/calendar-page.js';
import { NotificationsFeature } from './features/notifications.js';
import { TodosFeature } from './features/todos.js';
import { RoutinesFeature } from './features/routines.js';
import { UiFeature } from './features/ui.js';
import { ExportFeature } from './features/export.js';
import { BackupFeature } from './features/backup.js';
import { AttachmentsFeature } from './features/attachments.js';
import { UpdatesFeature } from './features/updates.js';
import { SelectionFeature } from './features/selection.js';
import { EditorBlocksFeature } from './features/editor-blocks.js';
import { EditorHistoryFeature } from './features/editor-history.js';
import { EditorToolsFeature } from './features/editor-tools.js';
import { NoteLinksFeature } from './features/note-links.js';
import { VersionDiffFeature } from './features/version-diff.js';
import { SlashMenuFeature } from './features/slash-menu.js';
import { NoteFilesFeature } from './features/note-files.js';
import { FolderLockFeature } from './features/folder-lock.js';
import { IdleLockFeature } from './features/idle-lock.js';
import { LockMetaFeature } from './features/lock-meta.js';
import { ListConvertFeature } from './features/list-convert.js';
import { TaskPriorityFeature } from './features/task-priority.js';
import { AutoLinksFeature } from './features/auto-links.js';
import { TagsFeature } from './features/tags.js';
import { ArchiveFeature } from './features/archive.js';
import { ToolbarMenusFeature } from './features/toolbar-menus.js';
import { FileNotesFeature } from './features/file-notes.js';
import { YearSummaryFeature } from './features/year-summary.js';
import { QuickNoteFeature } from './features/quick-note.js';
import { NoteGraphFeature } from './features/note-graph.js';
import { DashboardFeature } from './features/dashboard.js';
import { CommandPaletteFeature } from './features/command-palette.js';
import { TemplatesFeature } from './features/templates.js';
import { SelectMenusFeature } from './features/select-menus.js';
import { WindowDragFeature } from './features/window-drag.js';
import { WelcomeFeature } from './features/welcome.js';
import { MarkdownIoFeature } from './features/markdown-io.js';
import { FoldingFeature } from './features/folding.js';
import { TraySyncFeature } from './features/tray-sync.js';
import { FindReplaceFeature } from './features/find-replace.js';
import { NoteMinimapFeature } from './features/note-minimap.js';
import { NoteSideFeature } from './features/note-side.js';
import { NoteLookFeature } from './features/note-look.js';
import { i18n } from './i18n.js';

export class CapnoteApp {
  constructor() {
    this.currentNote = null;
    this.notes = [];
    this.folders = [];
    this.reminders = []; // Array of {id, noteId, datetime, noteTitle, dismissed}
    this.notifications = []; // Array of {id, noteId, noteTitle, message, time, read}
    this.todoSections = []; // Array of {id, name, todos: [{id, text, completed, createdAt}]}
    this.currentFilter = 'all';
    // The tag the list is filtered by (lower case), or null
    this.currentTag = null;
    this.currentSort = 'date-desc';
    this.selectedMood = null;
    this.selectedWeather = null;
    this.tags = [];
    this.originalNoteState = null;
    this.isResizing = false; // Flag to prevent re-renders during resize
    // Passwords of locked notes unlocked in this session (memory only, never persisted)
    this.unlockedNotes = new Map();
    // Locked folders opened in this session: id -> password; notes being encrypted into one
    this.unlockedFolders = new Map();
    this.folderSeals = new WeakMap();
    // Notes and folders picked with Ctrl/Cmd+click
    this.selectedNoteIds = new Set();
    this.selectedFolderIds = new Set();
    // Latest re-encryption request per note, so an older result never overwrites a newer one
    this.sealRequests = new WeakMap();

    this.savedSelection = null;

    this.init();
  }

  async init() {
    // Add platform class to body for platform-specific styling
    if (window.electronAPI && window.electronAPI.platform) {
      document.body.classList.add(`platform-${window.electronAPI.platform}`);
    }

    // Wait for i18n to be ready (resolves even when translations failed to load)
    if (i18n && i18n.ready) {
      await i18n.ready;
    }

    await this.initStorage();
    i18n.setLanguage(this.settings.language);
    await this.loadNotes();
    await this.loadReminders();
    await this.loadNotifications();
    await this.loadTodos();
    this.loadLooseTasks();
    await this.loadRoutines();
    this.loadTrash();
    this.loadUserTemplates();
    this.initializeElements();
    this.setupEventListeners();
    // The sections' headers open and close their lists (early: nothing later can keep it from it)
    this.setupSectionCollapse();
    // Ctrl+F / Ctrl+H in the open note
    this.setupFindReplace();
    // The note map (a setting)
    this.setupNoteMinimap();
    this.setupNoteSide();
    this.setupNoteLook();
    this.setupSettingsEventListeners();
    // The settings' drop-down lists in the app's own look
    this.enhanceSelects(this.settingsModal);
    // The window moves by the space under the note list too
    this.setupWindowDrag();
    this.setupResizeOptimization();
    this.loadSettings();
    // The user's name and photo at the top left, and their settings
    this.setupProfile();
    // The icon rail, the panel's name and counts, the saved state and the title bar's path
    this.setupRail();
    this.setupDeletedNotes();
    this.setupGallery();
    this.setupCalendarPage();
    // The older to-do page's tasks move into a note (the tasks page reads the notes)
    await this.migrateTodoSections();
    window.electronAPI?.setLanguage?.(i18n.getLanguage());
    this.loadSidebarPreference();
    this.initializeHamburgerIcon();
    this.updateUI();
    this.updateStats();
    this.updateTodosCount();
    this.startReminderChecker();
    // The routines page, its badge and the turns' notifications
    this.setupRoutines();
    this.cleanupUploads();
    this.setupUpdates();
    this.announceRestore();

    // Make sure the current filter (default: 'all') is applied so
    // the corresponding nav item appears active on startup
    this.changeFilter(this.currentFilter);

    // The page chosen in the settings: the last note, home, a new note, to-dos or notifications
    this.openStartupPage();
    // The first start opens on the welcome note
    if (this.isFirstRun) await this.addWelcomeNote();
    // A file Capnote was started on opens over it
    this.setupFileNotes();
    // The tray menu's theme and recent notes
    this.setupTraySync();
    // A note dragged onto the pinned section is pinned
    this.setupPinnedSectionDrop();
    // The first start asks for the user's name and photo
    this.maybeShowOnboarding();
  }

  initializeElements() {
    // Main screens
    this.welcomeScreen = document.getElementById('welcomeScreen');
    this.dashboard = document.getElementById('dashboard');
    this.dashboardDate = document.getElementById('dashboardDate');
    this.statTiles = document.getElementById('statTiles');
    this.calendarTitle = document.getElementById('calendarTitle');
    this.calendarPrevBtn = document.getElementById('calendarPrevBtn');
    this.calendarNextBtn = document.getElementById('calendarNextBtn');
    this.calendarTodayBtn = document.getElementById('calendarTodayBtn');
    this.calendarWeekdays = document.getElementById('calendarWeekdays');
    this.calendarGrid = document.getElementById('calendarGrid');
    this.calendarDayNotes = document.getElementById('calendarDayNotes');
    this.wordsCard = document.getElementById('wordsCard');
    this.calendarDayLabel = document.getElementById('calendarDayLabel');
    this.calendarDayList = document.getElementById('calendarDayList');
    this.moodChart = document.getElementById('moodChart');
    this.weatherChart = document.getElementById('weatherChart');
    this.wordsChart = document.getElementById('wordsChart');
    this.wordsTotal = document.getElementById('wordsTotal');
    this.noteEditor = document.getElementById('noteEditor');
    this.noteViewer = document.getElementById('noteViewer');
    this.notesList = document.getElementById('notesList');

    // Butonlar
    this.homeBtn = document.getElementById('homeBtn');
    this.readViewBtn = document.getElementById('readViewBtn');
    this.editNoteBtn = document.getElementById('editNoteBtn');
    this.deleteNoteBtn = document.getElementById('deleteNoteBtn');
    this.favoriteViewBtn = document.getElementById('favoriteViewBtn');
    this.duplicateNoteBtn = document.getElementById('duplicateNoteBtn');
    this.exportNoteBtn = document.getElementById('exportNoteBtn');

    // Form elementleri
    this.noteTitle = document.getElementById('noteTitle');
    this.richEditor = document.getElementById('noteContentEditable');
    this.searchInput = document.getElementById('searchInput');
    // Its shortcut, as the system writes it (Cmd on macOS)
    const shortcut = document.getElementById('searchShortcut');
    if (shortcut && window.electronAPI?.platform === 'darwin') shortcut.textContent = '⌘ + ⇧ + F';
    this.tagInput = document.getElementById('tagInput');
    this.tagsList = document.getElementById('tagsList');

    // New control elements
    this.sortBtn = document.getElementById('sortBtn');
    this.searchContainer = document.getElementById('searchContainer');
    this.sortDropdown = document.getElementById('sortDropdown');

    // Markdown controls
    this.toggleMarkdownBtn = document.getElementById('toggleMarkdownBtn');
    this.markdownEditor = document.getElementById('markdownEditor');
    this.markdownPreview = document.getElementById('markdownPreview');
    this.insertCodeBlockBtn = document.getElementById('insertCodeBlockBtn');
    this.browseImageBtn = document.getElementById('browseImageBtn');
    this.browseImageInput = document.getElementById('browseImageInput');

    // Formatting toolbar
    this.textColor = document.getElementById('textColor');
    this.bgColor = document.getElementById('bgColor');

    // Durum elementleri
    this.viewerTitle = document.getElementById('viewerTitle');
    this.viewerDate = document.getElementById('viewerDate');
    this.viewerMood = document.getElementById('viewerMood');
    this.viewerWeather = document.getElementById('viewerWeather');
    this.viewerTags = document.getElementById('viewerTags');
    this.viewerText = document.getElementById('viewerText');
    this.viewerWordCount = document.getElementById('viewerWordCount');

    // Reminders elements
    this.remindersList = document.getElementById('remindersList');
    this.remindersScreen = document.getElementById('remindersScreen');
    this.remindersNav = document.getElementById('remindersNav');
    this.reminderDatetime = document.getElementById('reminderDatetime');
    this.reminderRecurrence = document.getElementById('reminderRecurrence');
    this.reminderDateBtn = document.getElementById('reminderDateBtn');
    this.reminderTimeBtn = document.getElementById('reminderTimeBtn');
    this.reminderPicker = document.getElementById('reminderPicker');
    this.reminderTimePicker = document.getElementById('reminderTimePicker');
    this.reminderRepeat = document.getElementById('reminderRepeat');
    this.setReminderBtn = document.getElementById('setReminderBtn');
    this.noteRemindersList = document.getElementById('noteRemindersList');

    // Todos elements
    this.todosScreen = document.getElementById('todosScreen');
    this.todosNav = document.getElementById('todosNav');
    this.todosSectionsContainer = document.getElementById('todosSectionsContainer');
    this.showDoneTasksBtn = document.getElementById('showDoneTasksBtn');
    this.todosCount = document.getElementById('todosCount');

    // Notifications elements
    // Came-due reminders are a section of the reminders page
    this.notificationsSection = document.getElementById('notificationsSection');
    this.notificationsList = document.getElementById('notificationsList');
    this.activeNotificationsCount = document.getElementById('activeNotificationsCount');
    this.markAllReadBtn = document.getElementById('markAllReadBtn');

    this.viewerCharCount = document.getElementById('viewerCharCount');
    this.readingTime = document.getElementById('readingTime');
    this.lastModified = document.getElementById('lastModified');
    this.noteHistoryModal = document.getElementById('noteHistoryModal');
    this.historyBody = document.getElementById('historyBody');
    this.versionBanner = document.getElementById('versionBanner');
    this.versionBannerDate = document.getElementById('versionBannerDate');
    this.versionDiffBtn = document.getElementById('versionDiffBtn');
    this.versionDiffSummary = document.getElementById('versionDiffSummary');
    this.versionListBtn = document.getElementById('versionListBtn');
    this.versionCloseBtn = document.getElementById('versionCloseBtn');
    this.versionRestoreBtn = document.getElementById('versionRestoreBtn');
    this.closeHistoryModal = document.getElementById('closeHistoryModal');
    this.historyCloseBtn = document.getElementById('historyCloseBtn');

    // Editor meta bilgileri
    this.noteDate = document.getElementById('noteDate');

    // Filter tabs (modern navigation)
    this.filterTabs = document.querySelectorAll('.segment[data-filter]');

    // Notes list container
    this.notesListContainer = document.getElementById('notesListContainer');

    // Modal elementler
    this.confirmModal = document.getElementById('confirmModal');
    this.confirmBtn = document.getElementById('confirmBtn');
    this.cancelBtn = document.getElementById('cancelBtn');
    this.confirmMessage = document.getElementById('confirmMessage');
    this.exportModal = document.getElementById('exportModal');
    this.settingsModal = document.getElementById('settingsModal');

    // Settings elements
    this.settingsNav = document.getElementById('settingsNav');
    this.toggleNativeNotifications = document.getElementById('toggleNativeNotifications');
    this.reminderSoundSelect = document.getElementById('reminderSoundSelect');
    this.testNativeNotifBtn = document.getElementById('testNativeNotifBtn');
    this.clearAllDataBtn = document.getElementById('clearAllDataBtn');
    this.clearAllContentBtn = document.getElementById('clearAllContentBtn');
    this.themeChoices = document.getElementById('themeChoices');
    this.languageSelect = document.getElementById('languageSelect');
    this.accentYellowBtn = document.getElementById('accentYellow');
    this.accentCherryBtn = document.getElementById('accentCherry');
    this.accentAppleBtn = document.getElementById('accentApple');
    this.accentPurpleBtn = document.getElementById('accentPurple');
    this.accentBlueBtn = document.getElementById('accentBlue');
    this.syncFolderAccentToggle = document.getElementById('syncFolderAccentToggle');
    this.hideNoteIconsToggle = document.getElementById('hideNoteIconsToggle');
    this.folderGlowToggle = document.getElementById('folderGlowToggle');
    this.noteMinimapToggle = document.getElementById('noteMinimapToggle');
    this.compactListToggle = document.getElementById('compactListToggle');
    // System settings toggles
    this.startAtLoginToggle = document.getElementById('startAtLoginToggle');
    this.closeToTrayToggle = document.getElementById('closeToTrayToggle');
    this.quickNoteShortcutToggle = document.getElementById('quickNoteShortcutToggle');
    // General settings
    this.onNoteDeleteSelect = document.getElementById('onNoteDeleteSelect');
    this.startupPageSelect = document.getElementById('startupPageSelect');
    this.relockOnSelect = document.getElementById('relockOnSelect');
    this.idleLockSelect = document.getElementById('idleLockSelect');
    this.hideLockedTitlesToggle = document.getElementById('hideLockedTitlesToggle');
    this.lockedMoodToggle = document.getElementById('lockedMoodToggle');
    this.autoFormatToggle = document.getElementById('autoFormatToggle');

    // Folder elements
    this.addFolderBtn = document.getElementById('addFolderBtn');
    this.listContextMenu = document.getElementById('listContextMenu');
    this.focusModeBtn = document.getElementById('focusModeBtn');
    this.summaryScreen = document.getElementById('summaryScreen');
    this.summaryCard = document.getElementById('summaryCard');
    this.summaryTitle = document.getElementById('summaryTitle');
    this.summaryOpenBtn = document.getElementById('summaryOpenBtn');
    this.summaryBackBtn = document.getElementById('summaryBackBtn');
    this.summaryPrevBtn = document.getElementById('summaryPrevBtn');
    this.summaryNextBtn = document.getElementById('summaryNextBtn');
    this.summarySaveBtn = document.getElementById('summarySaveBtn');
    this.folderModal = document.getElementById('folderModal');
    this.folderNameInput = document.getElementById('folderNameInput');
    this.createFolderBtn = document.getElementById('createFolderBtn');
    this.cancelFolderBtn = document.getElementById('cancelFolderBtn');
    this.foldersList = document.getElementById('foldersList');
    this.importDataBtn = document.getElementById('importDataBtn');
    this.autoBackupsList = document.getElementById('autoBackupsList');
    this.exportDataBtn = document.getElementById('exportDataBtn');
    // Table modal elements (editor table insertion)
    this.insertTableBtn = document.getElementById('insertTableBtn');
    this.tableModal = document.getElementById('tableModal');
    this.linkModal = document.getElementById('linkModal');
    this.noteLinkMenu = document.getElementById('noteLinkMenu');
    this.slashMenu = document.getElementById('slashMenu');
    this.templateMenu = document.getElementById('templateMenu');
    this.newNoteTemplatesBtn = document.getElementById('newNoteTemplatesBtn');
    this.tagsScreen = document.getElementById('tagsScreen');
    this.tagsNavBtn = document.getElementById('tagsNavBtn');
    this.archiveScreen = document.getElementById('archiveScreen');
    this.folderLockScreen = document.getElementById('folderLockScreen');
    this.folderLockTitle = document.getElementById('folderLockTitle');
    this.folderLockIcon = document.getElementById('folderLockIcon');
    this.folderLockBody = document.getElementById('folderLockBody');
    this.graphScreen = document.getElementById('graphScreen');
    this.moodTotal = document.getElementById('moodTotal');
    this.weatherTotal = document.getElementById('weatherTotal');
    this.graphCanvas = document.getElementById('graphCanvas');
    this.graphSubtitle = document.getElementById('graphSubtitle');
    this.graphRangeTabs = document.getElementById('graphRange');
    this.graphFitBtn = document.getElementById('graphFitBtn');
    this.graphNavBtn = document.getElementById('graphNavBtn');
    this.archiveList = document.getElementById('archiveList');
    this.archiveNavBtn = document.getElementById('archiveNavBtn');
    this.archiveViewBtn = document.getElementById('archiveViewBtn');
    this.viewerArchived = document.getElementById('viewerArchived');
    this.viewerFile = document.getElementById('viewerFile');
    this.fileContextMenuToggle = document.getElementById('fileContextMenuToggle');
    this.hardwareAccelerationToggle = document.getElementById('hardwareAccelerationToggle');
    this.tagFilter = document.getElementById('tagFilter');
    this.clearTagFilterBtn = document.getElementById('clearTagFilterBtn');
    this.tagsCloud = document.getElementById('tagsCloud');
    this.tagNotesSection = document.getElementById('tagNotesSection');
    this.tagNotesLabel = document.getElementById('tagNotesLabel');
    this.tagNotesList = document.getElementById('tagNotesList');
    this.viewerFiles = document.getElementById('viewerFiles');
    this.editorFiles = document.getElementById('editorFiles');
    this.noteFileMenu = document.getElementById('noteFileMenu');
    this.addNoteFileBtn = document.getElementById('addNoteFileBtn');
    this.linkTextInput = document.getElementById('linkTextInput');
    this.linkUrlInput = document.getElementById('linkUrlInput');
    this.applyLinkBtn = document.getElementById('applyLinkBtn');
    this.removeLinkBtn = document.getElementById('removeLinkBtn');
    this.cancelLinkBtn = document.getElementById('cancelLinkBtn');
    this.insertLinkBtn = document.getElementById('insertLinkBtn');
    this.insertQuoteBtn = document.getElementById('insertQuoteBtn');
    this.insertDividerBtn = document.getElementById('insertDividerBtn');
    this.closeTableModal = document.getElementById('closeTableModal');
    this.tableRowsInput = document.getElementById('tableRows');
    this.tableColsInput = document.getElementById('tableCols');
    this.tableHeaderCheckbox = document.getElementById('tableHeader');
    this.insertTableConfirmBtn = document.getElementById('insertTableConfirmBtn');
    this.cancelTableBtn = document.getElementById('cancelTableBtn');
    this.toggleSidebarBtn = document.getElementById('toggleSidebar');
    this.editorSidebar = document.querySelector('.editor-sidebar');

    // Context menu
    this.contextMenu = document.getElementById('contextMenu');
    this.noteContextMenu = document.getElementById('noteContextMenu');
    this.selectionMenu = document.getElementById('selectionMenu');
    this.sidebarContent = document.querySelector('.sidebar-content');
    this.deleteFolderMenuItem = document.getElementById('deleteFolderMenuItem');
    this.renameFolderMenuItem = document.getElementById('renameFolderMenuItem');
    this.changeFolderColorMenuItem = document.getElementById('changeFolderColorMenuItem');
    this.pinFolderMenuItem = document.getElementById('pinFolderMenuItem');
    this.newSubfolderMenuItem = document.getElementById('newSubfolderMenuItem');
    this.lockFolderMenuItem = document.getElementById('lockFolderMenuItem');
    this.archiveFolderMenuItem = document.getElementById('archiveFolderMenuItem');
    this.relockFolderMenuItem = document.getElementById('relockFolderMenuItem');
    this.newNoteInFolderMenuItem = document.getElementById('newNoteInFolderMenuItem');
    this.folderColorModal = document.getElementById('folderColorModal');
    this.folderColorInput = document.getElementById('folderColorInput');
    this.saveFolderColorBtn = document.getElementById('saveFolderColorBtn');
    this.cancelFolderColorBtn = document.getElementById('cancelFolderColorBtn');
    this.closeFolderColorModal = document.getElementById('closeFolderColorModal');

    // Toast
    this.notification = document.getElementById('notification');
    this.notificationText = document.getElementById('notificationText');
    this.notificationIcon = document.getElementById('notificationIcon');

    // Stats

    // Mood and weather buttons
    this.moodBtns = document.querySelectorAll('.mood-btn');
    this.weatherBtns = document.querySelectorAll('.weather-btn');
    // Password Modal
    this.passwordModal = document.getElementById('passwordModal');
    this.passwordInput = document.getElementById('passwordInput');
    this.passwordModalTitle = document.getElementById('passwordModalTitle');
    this.passwordMessage = document.getElementById('passwordMessage');
    this.confirmPasswordBtn = document.getElementById('confirmPasswordBtn');
    this.cancelPasswordBtn = document.getElementById('cancelPasswordBtn');
    this.closePasswordModal = document.getElementById('closePasswordModal');

    // Note state tracking
    this.currentNoteContent = '';
    this.lastSavedContent = '';
    this.isAutoSaved = false;

    // Current note properties
    this.selectedMood = null;
    this.selectedWeather = null;
    this.tags = [];
    this.currentNote = null;
    this.isSidebarVisible = true;
  }

  setupEventListeners() {
    // Ctrl+A outside a field selects the open note's text only (not the window's labels)
    document.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'a') return;
      const el = document.activeElement;
      if (el?.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      const text = document.getElementById('viewerText');
      if (text && text.offsetParent) window.getSelection()?.selectAllChildren(text);
    });
    // Ctrl+C with nothing selected selects the whole line the caret is on (a task's text too),
    // and the browser's own copy takes it
    document.addEventListener(
      'keydown',
      (e) => {
        if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'c')
          return;
        this.selectCaretLine();
      },
      true
    );
    // A drag that ends anywhere leaves no drop marks behind (a row redrawn during the drop never
    // gets its own dragend)
    const clearDragMarks = () =>
      setTimeout(() => {
        this.hidePinZone?.();
        document.body.classList.remove('dragging-folder-note');
        document
          .querySelectorAll('.drag-over, .insert-before, .insert-after, .dragging')
          .forEach((el) =>
            el.classList.remove('drag-over', 'insert-before', 'insert-after', 'dragging')
          );
      }, 0);
    document.addEventListener('dragend', clearDragMarks, true);
    document.addEventListener('drop', clearDragMarks);
    this.setupAppShellEvents();
    this.setupSettingsControls();
    this.setupNoteActionEvents();
    this.setupViewerEvents();
    this.setupNoteListEvents();
    this.setupPreviewEvents();
    this.setupFolderEvents();
    this.setupSelectionEvents();
    this.setupReminderEvents();
    this.setupReminderForm();
    this.setupNoteProps();
    this.setupEditorEvents();
    this.setupInsertEvents();
    this.setupBlockEvents();
    this.setupEditorHistory();
    this.setupEditorTools();
    this.setupNoteLinks();
    this.setupSlashMenu();
    this.setupNoteFiles();
    this.setupTasksPage();
    this.setupTaskPriority();
    this.setupAutoLinks();
    this.setupFolderLock();
    this.setupIdleLock();
    this.setupTags();
    this.setupArchive();
    this.setupDashboard();
    this.setupTemplates();
    this.setupCustomDropdown();
    this.setupFormattingToolbar();
    this.setupToolbarMenus();
    this.setupYearSummary();
    this.setupQuickNote();
    this.setupNoteGraph();
    this.setupMoodWeatherSelectors();
    this.setupModalEvents();
    this.setupKeyboardShortcuts();
    this.setupAutoSave();
    this.setupCheckboxListeners();
  }

  // Select the line the caret is on, when nothing is selected: in the Markdown editor the text
  // line, in the editor or the viewer the block (paragraph, list item, task) without its sub-list
  selectCaretLine() {
    const area = document.activeElement;
    if (area === this.markdownEditor) {
      if (area.selectionStart !== area.selectionEnd) return;
      const value = area.value;
      const pos = area.selectionStart;
      const start = value.lastIndexOf('\n', pos - 1) + 1;
      let end = value.indexOf('\n', pos);
      if (end < 0) end = value.length;
      if (start === end) return;
      area.setSelectionRange(start, end);
      // The copy takes the line; the caret goes back where it was, so no selection shows
      this.afterLineCopy(() => area.setSelectionRange(pos, pos));
      return;
    }
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !sel.isCollapsed) return;
    const node = sel.anchorNode;
    const el = node?.nodeType === 1 ? node : node?.parentElement;
    const root = el?.closest('#noteContentEditable, #viewerText');
    if (!root) return;
    const block = el.closest('li, p, h1, h2, h3, h4, h5, h6, blockquote, pre, td, th, div');
    if (!block || block === root || !root.contains(block)) return;
    const range = document.createRange();
    range.selectNodeContents(block);
    const sub = [...block.children].find((c) => c.matches('ul, ol'));
    if (sub) range.setEndBefore(sub);
    if (!range.toString().trim()) return;
    const caret = sel.getRangeAt(0).cloneRange();
    sel.removeAllRanges();
    sel.addRange(range);
    this.afterLineCopy(() => {
      sel.removeAllRanges();
      sel.addRange(caret);
    });
  }

  // Runs restore once the copy has read the selection: at the end of the copy event when the
  // note's own copy filled the clipboard, else right after the browser's copy (before a paint)
  afterLineCopy(restore) {
    let done = false;
    const run = () => {
      if (done) return;
      done = true;
      window.removeEventListener('copy', onCopy);
      restore();
    };
    const onCopy = (e) => e.defaultPrevented && run();
    window.addEventListener('copy', onCopy);
    // No copy came (the key was taken elsewhere)
    setTimeout(run, 0);
  }

  // Window controls, main buttons and events sent by the main process
  setupAppShellEvents() {
    // Titlebar controls
    document.getElementById('minimizeBtn')?.addEventListener('click', () => {
      window.electronAPI.minimize();
    });

    document.getElementById('maximizeBtn')?.addEventListener('click', () => {
      window.electronAPI.maximize();
    });

    document.getElementById('closeBtn')?.addEventListener('click', () => {
      window.electronAPI.close();
    });

    // Hamburger menu
    document.getElementById('hamburgerBtn')?.addEventListener('click', () => {
      this.toggleSidebar();
    });

    // Ana butonlar
    this.homeBtn.addEventListener('click', () => this.showWelcome());

    this.settingsNav.addEventListener('click', () => this.showSettingsModal());

    // Tray context menu entries
    window.electronAPI.onOpenNotifications(() => this.showNotificationsScreen());
    window.electronAPI.onNewNote(() => this.createNewNote());
    window.electronAPI.onOpenSettings(() => this.showSettingsModal());

    // New note navigation item
    document.getElementById('newNoteNav')?.addEventListener('click', () => this.createNewNote());

    // Listen for native notification clicks forwarded from the main process
    try {
      if (
        window.electronAPI &&
        typeof window.electronAPI.onNativeNotificationClick === 'function'
      ) {
        window.electronAPI.onNativeNotificationClick((notificationId) => {
          try {
            if (notificationId) {
              this.markNotificationAsRead(String(notificationId));
            }
            this.showNotificationsScreen();
          } catch (e) {
            console.warn('Native notification click handler error', e);
            this.showNotificationsScreen();
          }
        });
      }
    } catch (e) {
      // ignore if bridge not available
    }
  }

  setupResizeOptimization() {
    let resizeTimer;

    const startResize = () => {
      if (!this.isResizing) {
        // Set flag immediately (synchronously) to prevent renders
        this.isResizing = true;
        document.body.classList.add('resizing');

        // Disable smooth scrolling during resize
        document.documentElement.style.scrollBehavior = 'auto';
      }
    };

    const endResize = () => {
      this.isResizing = false;
      document.body.classList.remove('resizing');

      // Re-enable smooth scrolling after resize
      document.documentElement.style.scrollBehavior = '';

      // Catch up on list updates that were skipped while resizing (e.g. a reminder fired)
      if (this.renderPendingAfterResize) {
        this.renderPendingAfterResize = false;
        this.updateNotesList();
        this.updateFoldersList();
      }
    };

    // Use passive event listener for better performance
    window.addEventListener(
      'resize',
      () => {
        startResize();
        clearTimeout(resizeTimer);
        // Increased timeout to 100ms to ensure resize is complete
        resizeTimer = setTimeout(endResize, 100);
      },
      { passive: true }
    );
  }

  // Every record id is a string; new ones are random UUIDs
  newId() {
    return crypto.randomUUID();
  }

  // Normalize stored references: ids become strings, and every "no folder/no note" value becomes null
  toId(value) {
    return value === null || value === undefined || value === '' || value === 'default'
      ? null
      : String(value);
  }

  // Sidebar count badges: hidden at zero unless they should always show
  setCount(el, count, { alwaysShow = false, emphasize = false } = {}) {
    if (!el) return;
    el.textContent = String(count);
    el.classList.toggle('hidden', !alwaysShow && count === 0);
    el.classList.toggle('is-emphasized', emphasize && count > 0);
  }

  // Date/number locale matching the UI language
  getLocale() {
    return i18n && i18n.currentLanguage === 'en' ? 'en-US' : 'tr-TR';
  }

  isEditorOpen() {
    return !!this.noteEditor && !this.noteEditor.classList.contains('hidden');
  }

  isViewerOpen() {
    return !!this.noteViewer && !this.noteViewer.classList.contains('hidden');
  }

  updateUI() {
    if (this.notes.length === 0) {
      this.showWelcome();
    } else {
      // Don't automatically open the first note here
      // Let loadLastViewedNote handle which note to open
      this.showViewer();
    }

    this.updateNotesList();
    this.updateFoldersList();
  }

  // The overview on the home page follows the notes
  updateStats() {
    this.renderPanelStats?.();
    // The tasks page's count follows the notes
    this.updateTodosCount?.();
    if (this.welcomeScreen && !this.welcomeScreen.classList.contains('hidden'))
      this.renderDashboard();
  }

  // Re-render everything that builds translated text in JS (static markup is handled by i18n.js)
  updateDynamicTranslations() {
    this.renderProfile?.();
    this.renderPanelStats?.();
    this.updateTitlebarCrumb?.();
    this.updatePropChips?.();
    this.renderReminderWhen?.();
    this.renderReminderSummary?.();
    if (!this.welcomeScreen.classList.contains('hidden')) this.renderDashboard();
    this.updateNotesList();
    this.updateFoldersList();
    this.updateRemindersView();
    this.updateNotificationsView();
    this.renderTodosSections();
    this.relabelTaskPriorityMenu?.();
    this.updateTagsDisplay();
    this.renderUpdateState();
    this.refreshSelectTriggers?.();
    // The reminder form's date and time buttons ("Date", "Time" until one is chosen)
    this.renderReminderWhen();

    if (this.currentNote) {
      if (this.isViewerOpen()) this.displayNote(this.currentNote);
      if (this.isEditorOpen()) {
        this.updateWordCount();
        this.updateCurrentDate();
        this.updateNoteRemindersDisplay();
      }
      if (this.noteHistoryModal && !this.noteHistoryModal.classList.contains('hidden')) {
        this.openNoteHistory();
      }
    }
  }

  toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const hamburgerBtn = document.getElementById('hamburgerBtn');

    if (sidebar.classList.contains('hidden')) {
      sidebar.classList.remove('hidden');
      hamburgerBtn.innerHTML = '<i class="fas fa-chevron-left"></i>';
    } else {
      sidebar.classList.add('hidden');
      hamburgerBtn.innerHTML = '<i class="fas fa-bars"></i>';
    }
  }

  initializeHamburgerIcon() {
    const sidebar = document.getElementById('sidebar');
    const hamburgerBtn = document.getElementById('hamburgerBtn');

    if (sidebar && hamburgerBtn) {
      if (sidebar.classList.contains('hidden')) {
        hamburgerBtn.innerHTML = '<i class="fas fa-bars"></i>';
      } else {
        hamburgerBtn.innerHTML = '<i class="fas fa-chevron-left"></i>';
      }
    }
  }

  toggleEditorSidebar() {
    // A file note has no sidebar (mood, weather, tags, reminders are a note's, not a file's)
    if (this.isFileNote(this.currentNote)) return;
    this.isSidebarVisible = !this.isSidebarVisible;
    this.applyEditorSidebar();
    this.setSetting('editorSidebarVisible', this.isSidebarVisible);
  }

  // Show or hide the editor sidebar for the note in the editor; a file note never has it
  // (The side panel became the row of properties under the title; a file note has none)
  applyEditorSidebar(note = this.currentNote) {
    if (this.isFileNote(note)) this.closePropsPopover?.();
  }

  loadSidebarPreference() {
    this.isSidebarVisible = this.settings.editorSidebarVisible;
    this.applyEditorSidebar();
  }
}

applyFeatures(CapnoteApp, [
  HtmlFeature,
  StorageFeature,
  SettingsFeature,
  LockFeature,
  NotesFeature,
  ScreensFeature,
  ViewerFeature,
  EditorFeature,
  EditorFormattingFeature,
  EditorInsertFeature,
  PreviewsFeature,
  NoteListFeature,
  FoldersFeature,
  RemindersFeature,
  ReminderFormFeature,
  NotePropsFeature,
  ProfileFeature,
  RailFeature,
  DeletedNotesFeature,
  GalleryFeature,
  CalendarPageFeature,
  NotificationsFeature,
  TodosFeature,
  RoutinesFeature,
  UiFeature,
  ExportFeature,
  BackupFeature,
  AttachmentsFeature,
  UpdatesFeature,
  SelectionFeature,
  EditorBlocksFeature,
  EditorHistoryFeature,
  EditorToolsFeature,
  NoteLinksFeature,
  VersionDiffFeature,
  SlashMenuFeature,
  NoteFilesFeature,
  FolderLockFeature,
  IdleLockFeature,
  LockMetaFeature,
  ListConvertFeature,
  TaskPriorityFeature,
  AutoLinksFeature,
  FoldingFeature,
  TagsFeature,
  ArchiveFeature,
  ToolbarMenusFeature,
  FileNotesFeature,
  YearSummaryFeature,
  QuickNoteFeature,
  NoteGraphFeature,
  DashboardFeature,
  CommandPaletteFeature,
  TemplatesFeature,
  SelectMenusFeature,
  WindowDragFeature,
  WelcomeFeature,
  MarkdownIoFeature,
  TraySyncFeature,
  FindReplaceFeature,
  NoteMinimapFeature,
  NoteSideFeature,
  NoteLookFeature,
]);
