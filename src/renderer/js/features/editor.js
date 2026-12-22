// Editor state: loading a note, change tracking, autosave, mood/weather and tags

import { i18n } from '../i18n.js';

export class EditorFeature {
  clearEditor() {
    this.closePropsPopover?.();
    this.noteTitle.value = '';
    this.richEditor.innerHTML = '';
    if (this.markdownEditor) this.markdownEditor.value = '';
    // clear the preview
    if (this.markdownPreview) this.hideMarkdownPreview();
    // A preview left open by the previous note hid the text area: show it again
    this.showRichEditor();
    this.clearSavedSelection();
    this.clearMoodWeatherSelection();
    this.clearTags();
    this.updateWordCount();
    // Nothing of the previous note stays: its toolbar state, a half-typed tag, its reminders
    this.resetToolbarState();
    if (this.tagInput) this.tagInput.value = '';
    this.updateNoteRemindersDisplay();
  }

  resetFormState() {
    this.selectedMood = null;
    this.selectedWeather = null;
    this.tags = [];
    this.clearMoodWeatherSelection();
    this.clearTags();
    this.updateWordCount();
  }

  // The editor's date line: the note's own date (when it was created), as its reading view shows
  // it; a note just being created shows now
  updateCurrentDate() {
    if (this.noteDate) {
      const created = new Date(this.currentNote?.createdAt || Date.now());
      const date = Number.isNaN(created.getTime()) ? new Date() : created;
      const locale = this.getLocale();
      this.noteDate.textContent = date.toLocaleDateString(locale, {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }

  // The note's word and character counts (stored with it; the viewer's strip shows them)
  updateWordCount() {
    // A Markdown note (or a file note) is counted from its text editor; a rich one from the rich
    // editor, whose innerText keeps the visible line breaks
    const source = this.isMarkdownEditing()
      ? this.markdownEditor.value
      : this.richEditor.innerText || this.richEditor.textContent || '';
    const text = source.replace(/\u00A0/g, ' ');
    const words = this.countWords(text);
    const chars = text.length;
    if (this.currentNote) {
      this.currentNote.wordCount = words;
      this.currentNote.charCount = chars;
    }
  }

  loadNoteInEditor(note) {
    setTimeout(() => this.updateTitlebarCrumb?.());
    this.applyNoteAccent(note);
    this.clearSavedSelection();
    this.renderNoteFiles(note);
    this.noteTitle.value = note.title;
    // Load either raw markdown or HTML depending on note.isMarkdown. A .md file is written as it
    // reads: its Markdown becomes the rich text of the editor (and goes back to Markdown on saving)
    if (this.isLiveMarkdown(note)) {
      // (the line breaks the parser leaves between blocks would show as empty lines)
      this.richEditor.innerHTML = this.markdownToNoteHtml(note.content || '').replace(
        />\s*\n\s*</g,
        '><'
      );
      this.upgradeImagesInEditor();
      this.prepareNoteLinks();
      if (this.markdownEditor) this.markdownEditor.value = '';
      // What the editor holds before any typing: unchanged, the file's own text is kept as it is
      this.liveBaseline = this.editorHtml();
      this.dressEditorQuotes();
    } else if (note.isMarkdown) {
      if (this.markdownEditor) {
        this.markdownEditor.value = note.content || '';
      }
      if (this.richEditor) {
        // Show rich editor as plain text fallback (hidden)
        this.richEditor.innerHTML = '';
      }
    } else {
      this.richEditor.innerHTML = this.noteHtml(note.content);
      this.dressEditorQuotes();
      // Copy buttons are viewer UI and must not end up in edited content
      this.richEditor.querySelectorAll('.code-copy-btn').forEach((btn) => btn.remove());
      // ensure any images in loaded content are wrapped and wired for resizing
      this.upgradeImagesInEditor();
      this.prepareNoteLinks();
      if (this.markdownEditor) this.markdownEditor.value = '';
    }
    // The toolbar and the tag field start clean; the toolbar follows the caret from here
    this.resetToolbarState();
    if (this.tagInput) this.tagInput.value = '';

    // Restore checkbox states from HTML attributes
    this.restoreCheckboxStates();

    this.selectedMood = note.mood;
    this.selectedWeather = note.weather;
    this.tags = [...(note.tags || [])];

    this.updateMoodWeatherDisplay();
    this.updateTagsDisplay();
    this.updateWordCount();
    this.updateCurrentDate();
    this.updateNoteRemindersDisplay();
    this.closePropsPopover?.();

    // Reset save button state - note is loaded as-is, no changes yet
    this.editorNoteId = note.id;
    this.lastSavedContent = this.getCurrentNoteContent();
    this.isAutoSaved = true;
    this.updateSaveButtonState();

    // Update favorite button state
    this.updateFavoriteButtons();
    // A file note is edited as the file's text, as its format is: no sidebar; a plain text file has
    // no toolbar, a .md file the toolbar of its Markdown
    this.noteEditor?.classList.toggle('is-file-note', !!note.filePath);
    // Its title is the file's name: it is not changed here (the file would not follow)
    this.noteTitle.readOnly = !!note.filePath;
    // A file's text has no hint while it is empty; a Markdown note keeps "Write Markdown"
    if (this.markdownEditor) {
      this.markdownEditor.placeholder = note.filePath ? '' : i18n.t('placeholders.markdown');
    }
    // Written in Markdown: a .md file, or a Markdown note (a .txt or .html file is edited as text too,
    // but is not Markdown)
    this.noteEditor?.classList.toggle(
      'is-markdown-note',
      !!note.isMarkdown && (!note.filePath || note.fileKind === 'md')
    );
    if (this.noteEditor)
      this.noteEditor.dataset.fileKind = note.filePath ? note.fileKind || '' : '';
    this.applyEditorSidebar(note);
    // The preview starts closed
    this.hideMarkdownPreview();
    // Show appropriate editor (markdownEditor for markdown notes)
    if (note.isMarkdown && !this.isLiveMarkdown(note)) {
      this.showMarkdownEditor();
    } else {
      this.showRichEditor();
    }
    // Undo starts from the note as it was opened
    this.resetEditorHistory?.();
  }

  restoreCheckboxStates() {
    // Sync checkbox properties from HTML attributes
    const checkboxes = this.richEditor.querySelectorAll('input[type="checkbox"]');
    checkboxes.forEach((checkbox) => {
      const shouldBeChecked = checkbox.hasAttribute('checked');
      checkbox.checked = shouldBeChecked;

      // Force visual update by re-setting the attribute
      if (shouldBeChecked) {
        checkbox.setAttribute('checked', 'checked');
      } else {
        checkbox.removeAttribute('checked');
      }

      // Also force a re-render by toggling a CSS property
      checkbox.style.accentColor = checkbox.style.accentColor || 'var(--primary-color)';
    });
  }

  // Content tracking for save button state
  trackContentChanges() {
    this.dressEditorQuotes();
    // Every change made by a tool is an undo step
    this.recordEditorHistory?.('step');
    const currentContent = this.getCurrentNoteContent();
    this.currentNoteContent = currentContent;
    this.updateSaveButtonState();
    this.scheduleAutoSave?.();
  }

  // A .md file note: edited as rich text that is written back as the file's Markdown
  isLiveMarkdown(note = this.currentNote) {
    return !!note?.filePath && note.fileKind === 'md';
  }

  // The open note's text as it is saved: the Markdown editor's text, the rich editor's HTML, or for
  // a .md file the rich text as Markdown (the file's own text while nothing was changed, so opening
  // a file does not reformat it)
  editorContent() {
    if (this.isLiveMarkdown()) {
      if (this.editorHtml() === this.liveBaseline) return this.currentNote.content || '';
      return this.htmlToMarkdown(this.editorHtml(), { keepBlank: true });
    }
    return this.isMarkdownEditing() ? this.markdownEditor.value : this.editorHtml();
  }

  // Whether the open note is edited as markdown (its preview can hide the markdown editor)
  isMarkdownEditing() {
    if (!this.markdownEditor) return false;
    if (this.isLiveMarkdown()) return false;
    return !!this.currentNote?.isMarkdown || !this.markdownEditor.classList.contains('hidden');
  }

  getCurrentNoteContent() {
    // Sync checkbox states to HTML before saving
    this.syncCheckboxStates();

    return {
      title: this.noteTitle.value.trim(),
      content: this.editorContent(),
      mood: this.selectedMood,
      weather: this.selectedWeather,
      tags: this.tags,
    };
  }

  syncCheckboxStates() {
    // Mirror each live checked state into the attribute so it is part of the saved HTML.
    // Toggling the attribute keeps the elements (and the caret) in place, unlike rebuilding them.
    this.richEditor.querySelectorAll('input[type="checkbox"]').forEach((checkbox) => {
      if (checkbox.checked) checkbox.setAttribute('checked', 'checked');
      else checkbox.removeAttribute('checked');
    });
  }

  // Notes save themselves as they are written: there is no Save button to keep up to date (the
  // callers stay, for what may show the state later)
  updateSaveButtonState() {}

  hasUnsavedChanges() {
    if (!this.originalNoteState) return true;

    const current = this.getCurrentNoteContent();
    const currentTags = [...(current.tags || [])].sort();
    const originalTags = [...(this.originalNoteState.tags || [])].sort();

    // Compare with original state
    return (
      current.title !== this.originalNoteState.title ||
      current.content !== this.originalNoteState.content ||
      current.mood !== this.originalNoteState.mood ||
      current.weather !== this.originalNoteState.weather ||
      JSON.stringify(currentTags) !== JSON.stringify(originalTags)
    );
  }

  // Whether the body of the note being edited has something in it: text, or an image, a table, a
  // rule, a task, code or an embed
  noteBodyHasContent() {
    const body = this.parseInertHtml(this.getCurrentNoteContent().content || '');
    return (
      !!body.textContent.replace(/\u200B/g, '').trim() ||
      !!body.querySelector('img, table, hr, input, pre, iframe')
    );
  }

  isCurrentNoteEmpty() {
    const content = this.getCurrentNoteContent();
    const hasTitle = content.title && content.title.trim();
    const hasContent = this.noteBodyHasContent();
    const hasMood = content.mood;
    const hasWeather = content.weather;
    const hasTags = content.tags && content.tags.length > 0;
    const hasFiles = this.noteFiles(this.currentNote).length > 0;

    return !hasTitle && !hasContent && !hasMood && !hasWeather && !hasTags && !hasFiles;
  }

  markAsSaved() {
    this.lastSavedContent = this.getCurrentNoteContent();
    this.isAutoSaved = true;
    this.updateSaveButtonState();
  }

  // Whether the editor holds something not saved into the note yet (since it was loaded or saved
  // last). Tags are compared with the note's own, as the editor's tag list changes in place.
  editorHasUnsavedEdits() {
    const note = this.currentNote;
    const last = this.lastSavedContent;
    if (!note || !last || typeof last !== 'object') return !!note;
    const now = this.getCurrentNoteContent();
    const tags = (list) => JSON.stringify([...(list || [])].sort());
    return (
      now.title !== last.title ||
      now.content !== last.content ||
      (now.mood || null) !== (last.mood || null) ||
      (now.weather || null) !== (last.weather || null) ||
      tags(now.tags) !== tags(note.tags)
    );
  }

  // The editor is hidden (another page opens) or the app quits: what it holds is saved now, without
  // waiting for the automatic save, which only saves while the editor is on screen
  keepEditorEdits() {
    // (cancelling lets the edits go)
    if (this.discardingEdits || !this.currentNote || !this.isEditorOpen()) return;
    this.cancelAutoSave?.();
    const note = this.currentNote;
    // Another note is opening: the one in the editor was saved before (leaveCurrentNote)
    if (note.id !== this.editorNoteId) return;
    // A note removed meanwhile (a new note cancelled) is not added back; a note locked again
    // meanwhile is not written with what the editor still shows
    if (!this.notes.includes(note)) return;
    if (this.isNoteLockedForView?.(note) || this.isNoteHiddenByFolderLock?.(note)) return;
    if (!this.mayStoreEditor() || !this.editorHasUnsavedEdits()) return;
    this.saveNote(true);
  }

  // The app is quitting (or installing an update): what the editor holds is saved now, without
  // waiting for the automatic save
  async saveBeforeQuit() {
    this.cancelAutoSave?.();
    if (this.currentNote && this.isEditorOpen() && this.mayStoreEditor()) {
      if (this.hasUnsavedChanges()) this.saveNote(true);
    }
    await this.saveNotes();
  }

  setupAutoSave() {
    window.electronAPI?.onSaveBeforeQuit?.(() => this.saveBeforeQuit());
    let autoSaveTimer;

    this.scheduleAutoSave = () => {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = setTimeout(() => {
        if (this.currentNote && this.isEditorOpen() && this.hasUnsavedChanges()) {
          this.saveNote(true); // Silent save
        }
      }, 2000);
    };

    this.cancelAutoSave = () => clearTimeout(autoSaveTimer);

    this.richEditor.addEventListener('input', this.scheduleAutoSave);
    this.noteTitle.addEventListener('input', this.scheduleAutoSave);
  }

  setupMoodWeatherSelectors() {
    this.moodBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        this.selectMood(e.currentTarget.dataset.mood);
        this.trackContentChanges(); // Track changes for save button
      });
    });

    this.weatherBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        this.selectWeather(e.currentTarget.dataset.weather);
        this.trackContentChanges(); // Track changes for save button
      });
    });
  }

  // Mood and Weather methods
  selectMood(mood) {
    // Toggle mood - clear if same mood is clicked again
    if (this.selectedMood === mood) {
      this.selectedMood = null;
    } else {
      this.selectedMood = mood;
    }
    this.updateMoodWeatherDisplay();
  }

  selectWeather(weather) {
    // Toggle weather - clear if same weather is clicked again
    if (this.selectedWeather === weather) {
      this.selectedWeather = null;
    } else {
      this.selectedWeather = weather;
    }
    this.updateMoodWeatherDisplay();
  }

  // The editor button for a mood or weather key; it carries the icon and the translated name
  findMoodButton(key) {
    return key ? [...this.moodBtns].find((btn) => btn.dataset.mood === key) : undefined;
  }

  findWeatherButton(key) {
    return key ? [...this.weatherBtns].find((btn) => btn.dataset.weather === key) : undefined;
  }

  updateMoodWeatherDisplay() {
    // Update mood buttons
    this.moodBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mood === this.selectedMood);
    });

    // Update weather buttons
    this.weatherBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.weather === this.selectedWeather);
    });
    this.updatePropChips?.();
  }

  clearMoodWeatherSelection() {
    this.selectedMood = null;
    this.selectedWeather = null;
    this.updateMoodWeatherDisplay();
  }

  // Tags methods
  addTag(tagText) {
    const lower = String(tagText || '').toLocaleLowerCase(this.getLocale());
    if (!tagText || this.tags.some((t) => t.toLocaleLowerCase(this.getLocale()) === lower)) return;

    // At most 3 tags per note
    if (this.tags.length >= 3) {
      this.showNotification(i18n.t('messages.maxTags'), 'warning');
      return;
    }

    this.tags.push(tagText);
    this.updateTagsDisplay();
    this.trackContentChanges(); // Track changes for save button
  }

  removeTag(tagText) {
    this.tags = this.tags.filter((tag) => tag !== tagText);
    this.updateTagsDisplay();
    this.trackContentChanges(); // Track changes for save button
  }

  updateTagsDisplay() {
    this.tagsList.innerHTML = '';
    this.tags.forEach((tag) => {
      const tagElement = document.createElement('span');
      tagElement.className = 'chip tag';
      tagElement.textContent = tag;
      const removeBtn = document.createElement('button');
      removeBtn.className = 'tag-remove';
      removeBtn.innerHTML = '<i class="fas fa-times"></i>';
      removeBtn.addEventListener('click', () => this.removeTag(tag));
      tagElement.appendChild(removeBtn);
      this.tagsList.appendChild(tagElement);
    });
    this.updatePropChips?.();
  }

  clearTags() {
    this.tags = [];
    this.updateTagsDisplay();
  }

  captureEditorSelection() {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      return;
    }

    const range = selection.getRangeAt(0);
    if (this.isSelectionInsideEditor(range.commonAncestorContainer)) {
      this.savedSelection = range.cloneRange();
    }
  }

  restoreEditorSelection() {
    if (!this.savedSelection) return;
    const selection = window.getSelection();
    if (!selection) return;
    // Already there: left alone. Setting the same place again would drop the formats waiting for
    // the next keystroke (bold, then underline: only the underline was kept)
    if (selection.rangeCount) {
      const now = selection.getRangeAt(0);
      const saved = this.savedSelection;
      if (
        this.richEditor?.contains(now.commonAncestorContainer) &&
        now.startContainer === saved.startContainer &&
        now.startOffset === saved.startOffset &&
        now.endContainer === saved.endContainer &&
        now.endOffset === saved.endOffset
      )
        return;
    }

    selection.removeAllRanges();
    const range = this.savedSelection.cloneRange
      ? this.savedSelection.cloneRange()
      : this.savedSelection;
    selection.addRange(range);
  }

  // The caret stands only in the text of a line (where it is not, it is not drawn: see
  // 05-editor.css, so its moving back is never seen). Left anywhere else (beside a task's box, in the
  // note itself between its blocks, in a list between its items) it goes into a line's text:
  // - beside a task's box: the start of that task's text; but when it came from that text (the
  //   left arrow at its start), the end of the line before
  // - between blocks: the next line's start, or the end of the one before when it was moving back
  // True when it was moved.
  snapCaretIntoLine() {
    const sel = window.getSelection();
    if (!sel?.rangeCount || !sel.isCollapsed) return false;
    const { startContainer: node, startOffset: offset } = sel.getRangeAt(0);
    const ed = this.richEditor;
    if (!ed.contains(node)) return false;
    const last = this.lastCaretPoint;
    const here = document.createRange();
    here.setStart(node, offset);
    // The point before may be gone, or past the end of a text that got shorter
    const lastLength =
      last?.node.nodeType === Node.TEXT_NODE ? last.node.length : last?.node.childNodes.length;
    const backward =
      !!last &&
      last.node.isConnected &&
      ed.contains(last.node) &&
      last.offset <= lastLength &&
      here.comparePoint(last.node, last.offset) > 0;
    const keep = () => {
      this.lastCaretPoint = { node, offset };
      return false;
    };
    const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    const lines = () =>
      [
        ...ed.querySelectorAll(
          'p, h1, h2, h3, h4, h5, h6, blockquote, pre, li, .checklist-item > label'
        ),
      ].filter((line) => !line.querySelector('p, li, .checklist-item, pre, blockquote'));
    let target;
    let atEnd;
    const item = el.closest('.checklist-item');
    if (item && ed.contains(item)) {
      const label = item.querySelector('label');
      if (!label || label.contains(node)) return keep();
      const fromThisText = backward && last && label.contains(last.node);
      if (fromThisText) {
        const all = lines();
        target = all[all.indexOf(label) - 1] || null;
        atEnd = true;
        if (!target) target = label;
      } else {
        target = label;
        // After the text only when the caret is past its end
        atEnd = here.comparePoint(label, label.childNodes.length) < 0;
      }
    } else if (node === ed || el.matches('ul, ol, .checklist')) {
      const all = lines();
      if (!all.length) return keep();
      const next = all.find((line) => here.comparePoint(line, 0) >= 0);
      const prev = [...all].reverse().find((line) => here.comparePoint(line, 0) < 0);
      if (backward && prev) {
        target = prev;
        atEnd = true;
      } else {
        target = next || prev;
        atEnd = !next;
      }
    } else return keep();
    if (!target) return keep();
    const range = document.createRange();
    range.selectNodeContents(target);
    range.collapse(!atEnd);
    this.lastCaretPoint = { node: range.startContainer, offset: range.startOffset };
    sel.removeAllRanges();
    sel.addRange(range);
    return true;
  }

  clearSavedSelection() {
    this.savedSelection = null;
  }

  isSelectionInsideEditor(node) {
    if (!this.richEditor || !node) return false;
    return this.richEditor.contains(node);
  }

  // Nothing written in the editor: empty, or one empty line (what stays after deleting
  // everything). The placeholder shows then, on that line.
  isEditorBlank() {
    const ed = this.richEditor;
    if (!ed.firstChild) return true;
    if (ed.childNodes.length !== 1 || ed.textContent.trim()) return false;
    const only = ed.firstChild;
    return (
      only.nodeType === Node.ELEMENT_NODE &&
      (only.tagName === 'P' || only.tagName === 'DIV') &&
      !only.className &&
      !only.querySelector(':not(br)')
    );
  }

  // Typing, selection tracking, the title field and tags
  setupEditorEvents() {
    // Rich editor events
    this.richEditor.addEventListener('input', () => {
      this.updateWordCount();
      this.trackContentChanges();
    });

    // The placeholder follows every change of the text: typing, loading a note, the tools
    const markBlank = () => this.richEditor.classList.toggle('is-blank', this.isEditorBlank());
    new MutationObserver(markBlank).observe(this.richEditor, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    markBlank();

    // Track selection for formatter usage
    this.richEditor.addEventListener('mouseup', () => this.captureEditorSelection());

    this.richEditor.addEventListener('keyup', () => this.captureEditorSelection());

    this.richEditor.addEventListener('mouseup', () => this.updateFormatPanelFromSelection());

    this.richEditor.addEventListener('keyup', () => this.updateFormatPanelFromSelection());

    // Selection change for the entire document
    document.addEventListener('selectionchange', () => {
      if (document.activeElement === this.richEditor) {
        if (this.snapCaretIntoLine()) return;
        this.captureEditorSelection();
        this.updateFormatPanelFromSelection();
      }
    });

    // Title input
    this.noteTitle.addEventListener('input', () => {
      this.updateCurrentDate();
      this.trackContentChanges();
      this.showTitleInList();
    });

    this.noteTitle.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        this.richEditor.focus();
      }
    });

    // Tags
    this.tagInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        this.addTag(e.target.value.trim());
        e.target.value = '';
      }
    });
  }
}
