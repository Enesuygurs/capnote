// Read-only note view, its checkboxes, code copy buttons and the history dialog

import { i18n } from '../i18n.js';

// A quote's last line that names who said it: "— Name, role"
const AUTHOR = /^\s*(?:—|–|--?)\s*(?=\p{L})/u;

export class ViewerFeature {
  // The line drawn under the title ends where the title's last row of text ends
  setupTitleLine() {
    if (this.viewerTitle) new ResizeObserver(() => this.fitTitleLine()).observe(this.viewerTitle);
  }

  fitTitleLine() {
    const range = document.createRange();
    range.selectNodeContents(this.viewerTitle);
    const last = [...range.getClientRects()].pop();
    if (!last) return;
    const width = last.right - this.viewerTitle.getBoundingClientRect().left;
    this.viewerTitle.style.setProperty('--title-line', `${Math.round(width)}px`);
  }

  // The nodes of the line that says who said a quote (its last line, "— Name, role"), or null
  quoteAuthorNodes(quote) {
    const line = quote.lastElementChild?.matches('p, div') ? quote.lastElementChild : quote;
    const nodes = [...line.childNodes];
    while (nodes.length && !nodes[nodes.length - 1].textContent.trim()) nodes.pop();
    const start = nodes.findLastIndex((node) => node.nodeName === 'BR') + 1;
    const author = nodes.slice(start);
    // The quote itself has to be there: on a line above, or in the quote right before
    const alone = start === 0 && (line === quote || line === quote.firstElementChild);
    if (!author.length || (alone && !quote.previousElementSibling?.matches('blockquote'))) {
      return null;
    }
    return AUTHOR.test(author.map((node) => node.textContent).join('')) ? author : null;
  }

  wrapQuoteAuthor(quote) {
    const author = this.quoteAuthorNodes(quote);
    if (!author) return null;
    const box = document.createElement('span');
    box.className = 'quote-author';
    author[0].before(box);
    box.append(...author);
    return box;
  }

  // Quotes on screen: the author's line under the quote becomes small, the name in bold; one that
  // comes with its own quotation mark gets no second one (the note itself is not changed)
  dressQuotes(root) {
    root.querySelectorAll('blockquote').forEach((quote) => {
      quote.classList.toggle('has-own-mark', /^\s*["“”«„]/.test(quote.textContent));
      const first = this.wrapQuoteAuthor(quote)?.firstChild;
      if (first?.nodeType !== Node.TEXT_NODE || !AUTHOR.test(first.data)) return;
      const [name, ...role] = first.data.replace(AUTHOR, '').split(',');
      const bold = document.createElement('b');
      bold.textContent = name;
      first.replaceWith('— ', bold, role.length ? `,${role.join(',')}` : '');
    });
  }

  // The same in the editor while it is written: the line is small as soon as it names someone, and
  // as large as the quote again when it no longer does. The caret stays; the box around the line
  // is not saved with the note (see editorHtml).
  dressEditorQuotes() {
    const ed = this.richEditor;
    if (!ed.querySelector('blockquote, .quote-author')) return;
    const sel = window.getSelection();
    const { anchorNode, anchorOffset, focusNode, focusOffset } = sel;
    let changed = false;
    const boxes = [...ed.querySelectorAll('.quote-author')];
    boxes.forEach((box) => {
      const quote = box.closest('blockquote');
      const author = quote && this.quoteAuthorNodes(quote);
      if (author?.length === 1 && author[0] === box && !box.querySelector('br')) return;
      box.replaceWith(...box.childNodes);
      changed = true;
    });
    ed.querySelectorAll('blockquote').forEach((quote) => {
      if (!quote.querySelector('.quote-author') && this.wrapQuoteAuthor(quote)) changed = true;
    });
    const at = (node) => node?.nodeType === Node.TEXT_NODE && ed.contains(node);
    if (changed && at(anchorNode) && at(focusNode)) {
      sel.setBaseAndExtent(anchorNode, anchorOffset, focusNode, focusOffset);
    }
  }

  // The rich editor's HTML as it is saved
  editorHtml() {
    if (!this.richEditor.querySelector('.quote-author')) return this.richEditor.innerHTML;
    const copy = this.richEditor.cloneNode(true);
    copy.querySelectorAll('.quote-author').forEach((box) => box.replaceWith(...box.childNodes));
    return copy.innerHTML;
  }

  displayNote(note) {
    // The title bar's path follows the note on screen (after it is drawn)
    setTimeout(() => this.updateTitlebarCrumb?.());
    // Showing a note (another one, or this one again) ends a version preview
    if (!note.isVersionPreview) this.clearVersionPreview();
    // An open note's own page shows its title (elsewhere a locked one's title may be hidden)
    this.viewerTitle.textContent = this.isNoteLockedForView(note)
      ? this.displayTitle(note)
      : note.title || i18n.t('messages.untitledNote');
    this.fitTitleLine();
    this.updateArchiveView?.();

    // A locked note shows only its lock page: none of the note's actions until it is opened
    this.noteViewer?.classList.toggle('is-locked', this.isNoteLockedForView(note));

    // Check if note is locked and not temporarily unlocked
    if (this.isNoteLockedForView(note)) {
      // The password is asked on the note's own page, under its lock
      this.viewerText.innerHTML = this.lockedNotePageHtml();
      this.wireLockedNotePage(note);
    } else if (note.fileKind && this.fileNoteViewerHtml(note) !== null) {
      // A text or HTML file shows as the file would
      this.viewerText.innerHTML = this.fileNoteViewerHtml(note);
    } else {
      if (note.isMarkdown) {
        try {
          this.viewerText.innerHTML = this.sanitizeHtml(
            window.marked && marked.parse ? marked.parse(note.content || '') : note.content || ''
          );
        } catch (e) {
          this.viewerText.textContent = note.content || '';
        }
      } else {
        this.viewerText.innerHTML = this.noteHtml(note.content);
      }
      // Attach copy buttons to code blocks in the viewer
      this.attachCopyButtonsToPre(this.viewerText);
      // Links to other notes show their current titles
      this.refreshNoteLinks(this.viewerText);
      this.dressQuotes(this.viewerText);
      // Lists with items under them and headings fold (an earlier version keeps no folds)
      this.makeFoldable(this.viewerText, note.isVersionPreview ? null : note.id);
    }
    this.renderNoteFiles(note);
    // A file note is its file, not a full note: no copy, history, export or archive
    ['duplicateNoteBtn', 'historyBtn', 'saveAsFileBtn', 'exportNoteBtn', 'archiveViewBtn'].forEach(
      (id) => {
        const btn = document.getElementById(id);
        if (btn) btn.hidden = this.isFileNote(note);
      }
    );
    // The "more" button only when its menu has something in it
    if (this.viewerMoreBtn) {
      this.viewerMoreBtn.hidden = ![...this.viewerMoreMenu.children].some((item) => !item.hidden);
    }
    // A file note has a "File path" button: its path on hover, a click shows the file in its folder
    if (this.viewerFile) {
      this.viewerFile.classList.toggle('hidden', !note.filePath);
      if (note.filePath) {
        this.viewerFile.querySelector('span').textContent = i18n.t('files.pathButton');
        this.viewerFile.title = `${note.filePath}\n${i18n.t('files.reveal')}`;
        this.viewerFile.querySelector('i').className = this.fileNoteIcon(note);
      }
    }

    // Restore checkbox states in viewer
    this.restoreCheckboxStatesInViewer();

    // Save last viewed note
    this.saveLastViewedNote(note.id);

    // Tarih bilgisi
    const createdDate = new Date(note.createdAt);
    const updatedDate = new Date(note.updatedAt);
    const locale = this.getLocale();
    this.viewerDate.textContent = createdDate.toLocaleDateString(locale, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    this.renderViewerPlace(note, updatedDate);

    // Mood and weather (a locked note shows them only once it is opened)
    const lockedNow = this.isNoteLockedForView(note);
    this.showMoodWeatherIcon(this.viewerMood, lockedNow ? null : this.findMoodButton(note.mood));
    this.showMoodWeatherIcon(
      this.viewerWeather,
      lockedNow ? null : this.findWeatherButton(note.weather)
    );
    this.startViewerMetaTicker();

    // Stats - compute from HTML content to avoid showing stale stored counts
    const lockedForView = this.isNoteLockedForView(note);
    const counts = lockedForView
      ? { words: note.wordCount || 0, chars: note.charCount || 0 }
      : this.countWordsAndCharsFromHtml(note.content || '');
    if (!lockedForView) {
      // Update in-memory note counts so subsequent actions use the up-to-date value
      note.wordCount = counts.words;
      note.charCount = counts.chars;
    }
    if (this.viewerWordCount)
      this.viewerWordCount.textContent = `${counts.words} ${i18n.t('stats.words')}`;
    if (this.viewerCharCount)
      this.viewerCharCount.textContent = `${counts.chars} ${i18n.t('stats.characters')}`;
    // Reading time calculation (baseline 200 words per minute)
    const WPM = 200;
    if (!counts.words) {
      this.readingTime.textContent = `0 ${i18n.t('stats.readingTime')}`;
    } else {
      const seconds = Math.ceil((counts.words / WPM) * 60);
      if (seconds < 60) {
        this.readingTime.textContent = `~${seconds} ${i18n.t('stats.readingTimeSeconds')}`;
      } else {
        const minutes = Math.round(seconds / 60);
        this.readingTime.textContent = `~${minutes} ${i18n.t('stats.readingTime')}`;
      }
    }
    // Show date + time for last modified (e.g. 12.10.2025 14:35)
    const locale2 = this.getLocale();
    this.lastModified.textContent = updatedDate.toLocaleString(locale2, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

    this.updateFavoriteButtons();
    this.renderNoteSide?.(note);
  }

  // Shows a copy of an editor button's icon and its name; empty when nothing is selected
  showMoodWeatherIcon(target, button) {
    const icon = button?.querySelector('i');
    const label = document.createElement('span');
    if (icon) label.textContent = i18n.t(button.dataset.i18nTitle);
    target.replaceChildren(...(icon ? [icon.cloneNode(), label] : []));
    target.title = icon ? button.title : '';
    // Carries the key so the icon gets the same color as in the editor
    target.dataset.tone = icon ? button.dataset.mood || button.dataset.weather : '';
  }

  historyDate(ts) {
    return new Date(ts).toLocaleString(this.getLocale(), {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  // The note's versions as a timeline, the newest first: the current one, then each earlier
  // version (the note as it was before an edit, saved at the time of the edit before it) with its
  // title and a way to view it, then the note's creation
  openNoteHistory() {
    const note = this.versionPreview?.note || this.currentNote;
    // A file note keeps no history
    if (!note || this.isNoteLockedForView(note) || this.isFileNote(note)) return;
    const hist = note.history || [];
    this.historyBody.innerHTML = '';

    const row = ({ kind, when, text, title, action }) => {
      const el = document.createElement('div');
      el.className = `history-row is-${kind}`;
      el.innerHTML =
        '<span class="history-dot"></span><div class="history-text"><span class="history-when"></span><span class="history-snippet"></span></div>';
      el.querySelector('.history-when').textContent = title;
      const snippet = el.querySelector('.history-snippet');
      snippet.textContent = [when, text].filter(Boolean).join(' · ');
      if (action) el.appendChild(action);
      return el;
    };
    const timeline = document.createElement('div');
    timeline.className = 'history-timeline';
    const words = (content) =>
      i18n.t('history.words', { count: this.countWordsAndCharsFromHtml(content || '').words });

    const updates = hist.filter((h) => h.type !== 'created');
    timeline.appendChild(
      row({
        kind: 'current',
        title: i18n.t('history.current'),
        when: this.historyDate(note.updatedAt),
        text: words(note.content),
      })
    );
    // An entry's version was saved by the edit before it (the first one at creation). Entries
    // whose text was not kept (older edits) are left out.
    const earlier = updates
      .map((h, i) => ({ version: h.version, savedAt: i > 0 ? updates[i - 1].ts : note.createdAt }))
      .filter(({ version }) => version);
    earlier.reverse().forEach(({ version, savedAt }) => {
      const view = document.createElement('button');
      view.type = 'button';
      view.className = 'btn-secondary btn-small history-view';
      view.innerHTML = '<i class="fas fa-eye"></i> <span></span>';
      view.querySelector('span').textContent = i18n.t('history.view');
      view.addEventListener('click', () => this.previewNoteVersion(note, version, savedAt));
      // Or straight to what changed since
      const compare = document.createElement('button');
      compare.type = 'button';
      compare.className = 'btn-icon btn-icon-sm history-compare';
      compare.innerHTML = '<i class="fas fa-code-compare"></i>';
      compare.title = i18n.t('history.compare');
      compare.setAttribute('aria-label', i18n.t('history.compare'));
      compare.addEventListener('click', () =>
        this.previewNoteVersion(note, version, savedAt, { diff: true })
      );
      const actions = document.createElement('div');
      actions.className = 'history-actions';
      actions.append(compare, view);
      timeline.appendChild(
        row({
          kind: 'version',
          title: this.historyDate(savedAt),
          text: version.title || i18n.t('messages.untitledNote'),
          action: actions,
        })
      );
    });
    if (note.createdAt) {
      timeline.appendChild(
        row({
          kind: 'created',
          title: i18n.t('viewer.created').replace(/:\s*$/, ''),
          when: this.historyDate(note.createdAt),
        })
      );
    }
    this.historyBody.appendChild(timeline);
    if (!earlier.length) {
      const empty = document.createElement('p');
      empty.className = 'history-empty';
      empty.textContent = i18n.t('viewer.noHistory');
      this.historyBody.appendChild(empty);
    }
    if (note.isLocked) {
      const hint = document.createElement('p');
      hint.className = 'history-empty';
      hint.textContent = i18n.t('history.lockedHint');
      this.historyBody.appendChild(hint);
    }
    if (this.noteHistoryModal.classList.contains('hidden')) this.showModal(this.noteHistoryModal);
  }

  // An earlier version shown in the viewer in place of the note, read-only, under a banner that
  // says which version it is and offers the comparison with now, the list, the current version
  // and a restore (diff: open it as the comparison)
  previewNoteVersion(note, version, savedAt, { diff = false } = {}) {
    this.hideModal(this.noteHistoryModal);
    const preview = {
      ...note,
      title: version.title,
      content: version.content,
      isMarkdown: !!version.isMarkdown,
      updatedAt: savedAt,
      isVersionPreview: true,
    };
    this.versionPreview = { note, version, savedAt };
    if (!this.isViewerOpen()) this.showViewer();
    this.displayNote(preview);
    this.noteViewer.classList.add('is-version-preview');
    this.versionBanner.classList.remove('hidden');
    this.versionBannerDate.textContent = i18n.t('history.versionOf', {
      date: this.historyDate(savedAt),
    });
    this.versionDiffBtn?.classList.remove('active');
    this.versionDiffBtn?.setAttribute('aria-pressed', 'false');
    this.versionDiffSummary?.classList.add('hidden');
    if (diff) this.toggleVersionDiff(true);
  }

  clearVersionPreview() {
    if (!this.versionPreview) return;
    this.versionPreview = null;
    this.noteViewer.classList.remove('is-version-preview');
    this.versionBanner.classList.add('hidden');
  }

  // Back to the note as it is now
  endVersionPreview() {
    const note = this.versionPreview?.note;
    this.clearVersionPreview();
    if (note && this.currentNote === note) this.displayNote(note);
  }

  restorePreviewedVersion() {
    const { note, version } = this.versionPreview || {};
    if (!note) return;
    this.clearVersionPreview();
    this.restoreNoteVersion(note, version);
  }

  // Attach a small copy button to every <pre> inside the given container
  attachCopyButtonsToPre(container) {
    if (!container) return;
    const pres = container.querySelectorAll('pre');
    pres.forEach((pre) => {
      // Older versions could persist copy buttons inside note content; replace them with live ones
      pre.querySelectorAll('.code-copy-btn').forEach((stale) => stale.remove());

      const btn = document.createElement('button');
      btn.className = 'code-copy-btn';
      btn.type = 'button';
      btn.title = i18n.t('messages.copyCode');
      btn.innerHTML = '<i class="fas fa-copy"></i>';

      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const text = pre.innerText || pre.textContent || '';
        try {
          await navigator.clipboard.writeText(text);
          btn.classList.add('copied');
          btn.title = i18n.t('messages.copied');
          // show toast
          if (this.showNotification)
            this.showNotification(i18n.t('messages.codeCopied'), 'success');
          setTimeout(() => {
            btn.classList.remove('copied');
            btn.title = i18n.t('messages.copyCode');
          }, 1200);
        } catch (err) {
          // fallback: select and execCommand
          try {
            const range = document.createRange();
            range.selectNodeContents(pre);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
            document.execCommand('copy');
            sel.removeAllRanges();
            btn.classList.add('copied');
            if (this.showNotification)
              this.showNotification(i18n.t('messages.codeCopied'), 'success');
            setTimeout(() => btn.classList.remove('copied'), 1200);
          } catch (e) {
            console.error('copy failed', e);
            if (this.showNotification)
              this.showNotification(i18n.t('messages.copyFailed'), 'error');
          }
        }
      });

      // The button sits on a box around the block, not in it: in the block it would scroll away
      // with a long line
      let box = pre.parentElement;
      if (!box?.classList.contains('code-block')) {
        box = document.createElement('div');
        box.className = 'code-block';
        pre.replaceWith(box);
        box.appendChild(pre);
      }
      box.querySelectorAll(':scope > .code-copy-btn').forEach((stale) => stale.remove());
      box.appendChild(btn);
    });
  }

  restoreCheckboxStatesInViewer() {
    // Sync checkbox properties from HTML attributes in viewer
    const checkboxes = this.viewerText.querySelectorAll('input[type="checkbox"]');
    checkboxes.forEach((checkbox) => {
      const shouldBeChecked = checkbox.hasAttribute('checked');

      // Force immediate visual update
      checkbox.checked = shouldBeChecked;

      // Force DOM to re-render by cloning and replacing
      const newCheckbox = checkbox.cloneNode(true);
      newCheckbox.checked = shouldBeChecked;
      if (shouldBeChecked) {
        newCheckbox.setAttribute('checked', 'checked');
      } else {
        newCheckbox.removeAttribute('checked');
      }

      checkbox.parentNode.replaceChild(newCheckbox, checkbox);
    });
  }

  setupCheckboxListeners() {
    // Editor: toggling a checkbox is a regular edit, so mark it dirty and let autosave persist it
    this.richEditor.addEventListener('change', (e) => {
      if (!e.target || e.target.type !== 'checkbox') return;
      this.trackContentChanges();
      this.scheduleAutoSave();
    });

    // Viewer: a click on a task's text ticks its own box (not through the label's id, which the
    // editor's copy of the note can share)
    this.viewerText.addEventListener('click', (e) => {
      const label = e.target.closest?.('.checklist-item > label');
      if (!label || e.target.closest('a')) return;
      e.preventDefault();
      const box = label.parentElement.querySelector(':scope > input[type="checkbox"]');
      if (box && !box.disabled) box.click();
    });

    // Viewer: a click on an image (not a linked one) shows it large over the window
    this.viewerText.addEventListener('click', (e) => {
      const img = e.target.closest?.('img');
      if (!img || img.closest('a') || !img.src) return;
      e.preventDefault();
      this.showImageSpotlight(img.src);
    });

    // Viewer: write only the toggled checkbox state back into the stored content.
    // The viewer DOM itself must never be saved (it contains UI such as copy buttons).
    this.viewerText.addEventListener('change', (e) => {
      if (!e.target || e.target.type !== 'checkbox' || !this.currentNote) return;
      if (this.currentNote.isMarkdown) return;

      const index = Array.from(this.viewerText.querySelectorAll('input[type="checkbox"]')).indexOf(
        e.target
      );
      const doc = new DOMParser().parseFromString(this.currentNote.content || '', 'text/html');
      const stored = doc.body.querySelectorAll('input[type="checkbox"]')[index];
      if (!stored) return;

      if (e.target.checked) stored.setAttribute('checked', 'checked');
      else stored.removeAttribute('checked');

      this.currentNote.content = doc.body.innerHTML;
      this.currentNote.updatedAt = new Date().toISOString();
      this.saveNotes();
      if (this.currentNote.isLocked) this.resealNote(this.currentNote);
    });
  }

  // The menu of the viewer's other actions (copy, history, export, archive)
  // (byKeyboard: its first item takes the focus, as a keyboard user goes on from there)
  toggleViewerMoreMenu(
    open = this.viewerMoreMenu.classList.contains('hidden'),
    byKeyboard = false
  ) {
    const menu = this.viewerMoreMenu;
    if (!open) {
      menu.classList.add('hidden');
      this.viewerMoreShield?.classList.add('hidden');
      this.viewerMoreBtn.setAttribute('aria-expanded', 'false');
      this.viewerMoreBtn.classList.remove('active');
      return;
    }
    const rect = this.viewerMoreBtn.getBoundingClientRect();
    this.viewerMoreShield?.classList.remove('hidden');
    menu.classList.remove('hidden');
    const width = menu.getBoundingClientRect().width;
    this.positionMenu(menu, rect.right - width, rect.bottom + 4);
    this.viewerMoreBtn.setAttribute('aria-expanded', 'true');
    this.viewerMoreBtn.classList.add('active');
    if (byKeyboard) menu.querySelector('.menu-item:not([hidden])')?.focus();
  }

  setupViewerMoreMenu() {
    this.viewerMoreBtn = document.getElementById('viewerMoreBtn');
    this.viewerMoreMenu = document.getElementById('viewerMoreMenu');
    if (!this.viewerMoreBtn || !this.viewerMoreMenu) return;
    // The menu lives over the whole window, with a clear layer under it while it is open: a click
    // anywhere else (the title bar and the header too, which the window is dragged by and which
    // take no clicks of their own) lands on the layer and closes it
    document.body.appendChild(this.viewerMoreMenu);
    this.viewerMoreShield = document.createElement('div');
    this.viewerMoreShield.className = 'menu-shield hidden';
    this.viewerMoreShield.addEventListener('mousedown', (e) => {
      e.preventDefault();
      this.toggleViewerMoreMenu(false);
    });
    this.viewerMoreShield.addEventListener('contextmenu', (e) => e.preventDefault());
    document.body.appendChild(this.viewerMoreShield);
    this.viewerMoreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      // A click from the keyboard (Enter, Space) has no pointer position
      this.toggleViewerMoreMenu(undefined, e.detail === 0);
    });
    // A choice closes it (the item's own action runs too)
    this.viewerMoreMenu.addEventListener('click', () => this.toggleViewerMoreMenu(false));
    this.viewerMoreMenu.addEventListener('keydown', (e) => {
      const items = [...this.viewerMoreMenu.querySelectorAll('.menu-item:not([hidden])')];
      const at = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') items[(at + 1) % items.length]?.focus();
      else if (e.key === 'ArrowUp') items[(at - 1 + items.length) % items.length]?.focus();
      else if (e.key === 'Escape') {
        this.toggleViewerMoreMenu(false);
        this.viewerMoreBtn.focus();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    });
    document.addEventListener('mousedown', (e) => {
      if (!e.target.closest?.('.viewer-more, #viewerMoreMenu')) this.toggleViewerMoreMenu(false);
    });
    window.addEventListener('blur', () => this.toggleViewerMoreMenu(false));
    // Resizing the window (full screen too) would leave it away from its button: it closes
    window.addEventListener('resize', () => this.toggleViewerMoreMenu(false));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.viewerMoreMenu.classList.contains('hidden')) {
        this.toggleViewerMoreMenu(false);
      }
    });
  }

  // Edit the note on screen with the caret at a point of its text (a double-click anywhere in the
  // note: on its text, a task, an image or the empty space around; the caret at the end there).
  // Not on a link, a field or a button, which have their own clicks; not on an earlier version or
  // a note still locked. A double-click on a task ticks it twice, so it stays as it was.
  async editAtPoint(e) {
    const note = this.currentNote;
    if (!note || note.isVersionPreview || this.versionPreview || this.isNoteLockedForView(note)) {
      return;
    }
    if (e.target.closest('a, input, button, textarea, .locked-note-message')) return;
    const range = document.caretRangeFromPoint?.(e.clientX, e.clientY);
    const offset =
      range && this.viewerText.contains(range.startContainer)
        ? this.pointOffsetIn(this.viewerText, range)
        : null;
    window.getSelection()?.removeAllRanges();
    await this.editCurrentNote();
    if (!this.isEditorOpen() || this.isMarkdownEditing?.()) return;
    if (offset !== null) this.placeCaretAtPointOffset(this.richEditor, offset);
    else this.placeCaretAtEnd(this.richEditor);
  }

  // Note history dialog
  // An image shown large over a dimmed window; a click anywhere or Esc closes it
  showImageSpotlight(src) {
    document.querySelector('.image-spotlight')?.remove();
    const box = document.createElement('div');
    box.className = 'image-spotlight';
    const img = document.createElement('img');
    img.src = src;
    img.alt = '';
    // As large as the window allows, small images too
    const fit = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (!w || !h) return;
      const scale = Math.min((window.innerWidth - 64) / w, (window.innerHeight - 64) / h);
      img.style.width = `${Math.round(w * scale)}px`;
    };
    if (img.complete) fit();
    else img.addEventListener('load', fit, { once: true });
    box.appendChild(img);
    const close = () => {
      box.classList.remove('open');
      document.removeEventListener('keydown', onKey, true);
      setTimeout(() => box.remove(), 160);
    };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    box.addEventListener('click', close);
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(box);
    requestAnimationFrame(() => box.classList.add('open'));
  }

  // Above the title, the dates and the note's mood and weather take turns, with the
  // same fade and rise as the figures beside the name; with none of those, the dates stay
  startViewerMetaTicker() {
    clearInterval(this.viewerMetaTimer);
    const swap = document.getElementById('viewerMetaSwap');
    if (!swap) return;
    const dates = swap.querySelector('.viewer-meta-dates');
    const props = swap.querySelector('.viewer-meta-props');
    swap.classList.remove('is-swapping');
    dates.classList.remove('hidden');
    props.classList.add('hidden');
    const any = [...props.children].some((el) => el.childNodes.length);
    if (!any) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.viewerMetaTimer = setInterval(() => {
      if (!this.windowInUse() || swap.matches(':hover') || this.currentScreen !== 'viewer') return;
      const flip = () => {
        dates.classList.toggle('hidden');
        props.classList.toggle('hidden');
      };
      if (reduce) return flip();
      swap.classList.add('is-swapping');
      setTimeout(() => {
        flip();
        swap.classList.remove('is-swapping');
      }, 160);
    }, 3600);
  }

  // The bar over the note: its folders, each a tag in its color (a note in no folder: "Notes"),
  // then its title
  renderViewerCrumb(note) {
    const crumb = document.getElementById('viewerCrumb');
    if (!crumb) return;
    crumb.replaceChildren();
    const folders = note.folderId ? [...(this.folderChain?.(note.folderId) || [])].reverse() : [];
    const parts = folders.filter((f) => f.name);
    const chevron = () => {
      const sep = document.createElement('i');
      sep.className = 'fas fa-chevron-right viewer-crumb-sep';
      return sep;
    };
    if (parts.length) {
      parts.forEach((f) => {
        const tag = document.createElement('span');
        tag.className = 'viewer-crumb-folder';
        tag.style.setProperty('--crumb-tone', this.safeColor(f.color));
        const dot = document.createElement('i');
        dot.className = 'viewer-crumb-dot';
        tag.append(dot, this.folderDisplayName?.(f) || f.name);
        crumb.append(tag, chevron());
      });
    } else {
      const tag = document.createElement('span');
      tag.className = 'viewer-crumb-folder is-plain';
      tag.textContent = i18n.t('nav.notes');
      crumb.append(tag, chevron());
    }
    // The note's own icon in its color before its title
    if (note.icon || note.color) {
      const icon = document.createElement('i');
      icon.className = 'viewer-crumb-icon';
      crumb.append(this.paintNoteIcon(icon, note));
    }
    const title = document.createElement('span');
    title.className = 'viewer-crumb-title';
    const locked = this.isNoteLockedForView?.(note);
    title.textContent =
      (locked ? this.displayTitle(note) : note.title) || i18n.t('messages.untitledNote');
    crumb.append(title);
  }

  // Above the title: the note's folder (a small square in its color and its name) and when it was
  // last edited ("Edited 2 hours ago")
  renderViewerPlace(note, updatedDate) {
    const place = document.getElementById('viewerFolder');
    if (place) {
      place.replaceChildren();
      const folder = note.folderId ? this.folderById?.(note.folderId) : null;
      const name = folder ? this.folderDisplayName?.(folder) || folder.name : '';
      // The folder's color tints its tag and the top of the note
      const viewer = document.getElementById('noteViewer');
      viewer?.classList.toggle('has-folder-tone', !!name);
      if (name) {
        const dot = document.createElement('i');
        dot.className = 'viewer-folder-dot';
        dot.style.background = this.safeColor(folder.color);
        place.append(dot, name);
        viewer?.style.setProperty('--folder-tone', this.safeColor(folder.color));
      } else viewer?.style.removeProperty('--folder-tone');
    }
    this.renderViewerCrumb(note);
    const edited = document.getElementById('viewerEdited');
    if (!edited) return;
    const seconds = (Date.now() - updatedDate.getTime()) / 1000;
    if (!Number.isFinite(seconds) || note.isVersionPreview) {
      edited.textContent = '';
      return;
    }
    let when;
    if (seconds < 60) when = i18n.t('viewer.justNow');
    else {
      const units = [
        ['year', 31536000],
        ['month', 2592000],
        ['week', 604800],
        ['day', 86400],
        ['hour', 3600],
        ['minute', 60],
      ];
      const [unit, size] = units.find(([, s]) => seconds >= s);
      when = new Intl.RelativeTimeFormat(this.getLocale(), { numeric: 'auto' }).format(
        -Math.floor(seconds / size),
        unit
      );
    }
    edited.textContent = i18n.t('viewer.edited', { when });
  }

  setupViewerEvents() {
    // History button opens history modal (instead of clicking date)
    this.historyBtn = document.getElementById('historyBtn');

    this.historyBtn?.addEventListener('click', () => this.openNoteHistory());
    this.setupViewerMoreMenu();

    // A double-click on the note's text opens it for editing, the caret where it was clicked
    this.noteViewer
      .querySelector('.viewer-content')
      ?.addEventListener('dblclick', (e) => this.editAtPoint(e));
    this.versionDiffBtn?.addEventListener('click', () => this.toggleVersionDiff());
    this.versionListBtn?.addEventListener('click', () => this.openNoteHistory());
    this.versionCloseBtn?.addEventListener('click', () => this.endVersionPreview());
    this.versionRestoreBtn?.addEventListener('click', () => this.restorePreviewedVersion());

    // History modal close handlers
    this.closeHistoryModal?.addEventListener('click', () => this.hideModal(this.noteHistoryModal));

    this.historyCloseBtn?.addEventListener('click', () => this.hideModal(this.noteHistoryModal));
  }
}
