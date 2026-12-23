// Folders: create, rename, color, reorder, delete and moving notes between them

import { nextFolderColor } from '../folder-palette.js';
import { i18n } from '../i18n.js';

export class FoldersFeature {
  // ============ The folder tree ============
  // A folder can be in another one (its parentId); a folder without one, or whose parent is gone,
  // is at the top of the list.

  folderParentId(folder) {
    const parentId = folder?.parentId;
    return parentId && this.folders.some((f) => f.id === parentId) ? parentId : null;
  }

  // The folders right inside a folder (null: the top of the list), in their order
  childFolders(parentId = null) {
    return this.folders.filter((f) => this.folderParentId(f) === parentId);
  }

  // The folders the list shows inside a folder: an archived one is on the archive page
  listedFolders(parentId = null) {
    return this.childFolders(parentId).filter((f) => !f.isArchived);
  }

  // Every folder inside a folder, at any depth
  folderDescendantIds(folderId) {
    const ids = [];
    const walk = (id) =>
      this.childFolders(id).forEach((child) => {
        ids.push(child.id);
        walk(child.id);
      });
    walk(folderId);
    return ids;
  }

  // The folder and its parents up to the top, the top one first
  folderAncestors(folder) {
    const chain = [];
    const seen = new Set();
    for (
      let f = folder;
      f && !seen.has(f.id);
      f = this.folders.find((x) => x.id === this.folderParentId(f))
    ) {
      seen.add(f.id);
      chain.unshift(f);
    }
    return chain;
  }

  // Whether a dragged folder can go into this one: not into itself, not into a folder inside it,
  // and not where it already is
  canNestFolder(folderId, parentId) {
    const folder = this.folders.find((f) => f.id === folderId);
    if (!folder || !parentId || folderId === parentId) return false;
    if (this.folderParentId(folder) === parentId) return false;
    return !this.folderDescendantIds(folderId).includes(parentId);
  }

  // Put a folder into another one (null: the top of the list). A folder cannot go into itself or
  // into one of its own folders. A folder in another one is not pinned.
  async moveFolder(folderId, parentId) {
    const folder = this.folders.find((f) => f.id === folderId);
    if (!folder) return;
    const target = parentId || null;
    if (this.blockedByFolderLock(target)) return;
    if (target === folderId || (target && this.folderDescendantIds(folderId).includes(target))) {
      this.showNotification(i18n.t('folders.cannotMoveInside'), 'warning');
      return;
    }
    if (this.folderParentId(folder) === target) return;
    if (target) {
      folder.parentId = target;
      if (folder.isPinned) this.setPinned(folder, false);
      const parent = this.folders.find((f) => f.id === target);
      if (parent) parent.expanded = true;
    } else {
      delete folder.parentId;
    }
    // Its custom place belonged to the other list
    delete folder.order;
    await this.saveFolders();
    this.updateFoldersList();
    // A closed locked folder whose name is hidden is not named
    const where = target ? this.folderDisplayName(this.folderById(target)) : i18n.t('nav.notes');
    const name = this.folderDisplayName(folder);
    this.showNotification(i18n.t('folders.moved', { name, folder: where }), 'success');
  }

  showFolderModal(parentId = null) {
    this._renamingFolderId = null;
    // A new folder goes into this one (null: the top of the list)
    this._newFolderParentId = parentId;
    this.openPencilBox('folder', { parentId });
  }

  hideFolderModal() {
    this.hideModal(this.folderModal);
    if (this.lookDraft) this.leavePencilBox();
  }

  // The window for the folder's name, color and icon
  renameSelectedFolder() {
    if (!this.selectedFolderId) return;
    const folder = this.folders.find((f) => f.id === this.selectedFolderId);
    if (!folder) return;
    // A hidden name is not shown to be changed: the folder is opened first
    if (this.isFolderNameHidden(folder) && this.blockedByFolderLock(folder.id)) return;
    this._renamingFolderId = folder.id;
    this.openPencilBox('editFolder', { folder });
  }

  async createFolder() {
    const name = this.folderNameInput.value.trim();

    if (!name) {
      this.showNotification(i18n.t('messages.folderNameEmpty'), 'warning');
      return;
    }

    if (name.length > 50) {
      this.showNotification(i18n.t('messages.folderNameTooLong'), 'warning');
      return;
    }

    // Two folders side by side (in the same folder) cannot share a name; renaming a folder to
    // another capitalisation of its own name is allowed
    const renaming = this.folders.find((f) => f.id === this._renamingFolderId);
    const parentId = renaming ? this.folderParentId(renaming) : this._newFolderParentId || null;
    if (
      this.childFolders(parentId).some(
        (folder) =>
          folder.id !== this._renamingFolderId && folder.name.toLowerCase() === name.toLowerCase()
      )
    ) {
      this.showNotification(i18n.t('messages.folderNameExists'), 'warning');
      return;
    }

    // The color and icon chosen in the window (a folder made without it gets the next color)
    const look = this.lookDraft;

    // If we're in rename mode, update the existing folder
    if (this._renamingFolderId) {
      const folder = this.folders.find((f) => f.id === this._renamingFolderId);
      if (folder) {
        const renamed = folder.name !== name;
        folder.name = name;
        if (look) {
          folder.color = look.color;
          if (look.icon) folder.icon = look.icon;
          else delete folder.icon;
        }
        await this.resealFolderName(folder);
        await this.saveFolders();
        this.hideFolderModal();
        this.updateFoldersList();
        // The open note's folder tag and the folder's page follow
        const note = this.currentNote;
        if (note?.folderId === folder.id && this.isViewerOpen?.())
          this.renderViewerPlace(note, new Date(note.updatedAt || note.createdAt));
        this.refreshFolderPage();
        this.refreshNoteGraph();
        this.showNotification(
          renamed
            ? i18n.t('messages.folderRenamed', { name })
            : i18n.t('pencilBox.folderSaved', { name }),
          'success'
        );
      }
      this._renamingFolderId = null;
      return;
    }

    const folder = {
      id: this.newId(),
      name: name,
      createdAt: new Date().toISOString(),
      color: look?.color || this.getNewFolderColor(),
      expanded: true,
    };
    if (look?.icon) folder.icon = look.icon;
    if (parentId) {
      folder.parentId = parentId;
      // The folder it goes into opens, so the new one shows
      const parent = this.folders.find((f) => f.id === parentId);
      if (parent) parent.expanded = true;
    }
    this._newFolderParentId = null;

    this.folders.push(folder);
    await this.saveFolders();
    this.hideFolderModal();
    this.updateFoldersList();
    this.showNotification(i18n.t('messages.folderCreated', { name }), 'success');
    if (this.currentFilter === 'favorites') this.updateNotesList();
  }

  // True while a folder (not a note) is being dragged; folder drags carry 'text/folder-id'.
  // Reading drag data during dragover can throw, so the type list is checked first.
  isDraggingFolder(e) {
    const types = e.dataTransfer && e.dataTransfer.types ? Array.from(e.dataTransfer.types) : [];
    if (types.includes('text/folder-id')) return true;
    try {
      return Boolean(e.dataTransfer.getData && e.dataTransfer.getData('text/folder-id'));
    } catch {
      return false;
    }
  }

  getNewFolderColor() {
    // If sync-to-accent is enabled, return the accent color
    if (this.settings.syncFolderAccent) {
      return (
        this.settings.accentColor ||
        getComputedStyle(document.documentElement).getPropertyValue('--accent-color').trim() ||
        '#f59e0b'
      );
    }

    // One family of tones (folder-palette.js): the one farthest from the folders' colors now
    return nextFolderColor(this.folders.map((f) => f.color));
  }

  updateFoldersList() {
    if (!this.foldersList) return;

    // Skip rendering during window resize for better performance; redone when resizing ends
    if (this.isResizing) {
      this.renderPendingAfterResize = true;
      return;
    }

    this.foldersList.innerHTML = '';

    // Compute visible counts per folder and skip folders with zero visible notes
    const treatAsFilter = this.isViewFiltered();

    // The notes list draws the pinned folders (among the pinned notes, in the order they were
    // pinned) and, in the custom order, the unpinned folders too (among the notes)
    const amongNotes = this.currentSort === 'manual';
    // Only the top folders: each folder draws the folders inside it
    this.listedFolders(null).forEach((folder) => {
      if (folder.isPinned || amongNotes) return;
      // If current filter/search should restrict visibility, hide folders with zero visible notes
      if (treatAsFilter && this.folderHiddenByView(folder.id)) return;
      this.foldersList.appendChild(this.createFolderElement(folder));
    });
    this.updateNotesList();
    if (amongNotes) return;
    // Ensure folder notes are populated after rebuilding the DOM
    this.updateFolderNotes();
    this.restoreFolderExpansion();
  }

  // A folder shows its notes when its header is expanded
  restoreFolderExpansion() {
    document.querySelectorAll('.folder-notes-container[data-folder-id]').forEach((container) => {
      const folderId = container.getAttribute('data-folder-id');
      const header = document.querySelector(`.folder-item[data-folder-id="${folderId}"]`);
      if (header && header.classList.contains('expanded')) {
        container.style.display = 'block';
      } else {
        container.style.display = 'none';
      }
    });
  }

  // Update the visible count badge for a folder and the folders it is in
  updateFolderCountInDOM(folderId) {
    const folder = this.folders.find((f) => f.id === folderId);
    if (!folder) return;
    this.folderAncestors(folder).forEach((f) => this.updateOneFolderCount(f.id));
  }

  updateOneFolderCount(folderId) {
    if (!folderId) return;
    const countEl = document.querySelector(
      `.folder-item[data-folder-id="${folderId}"] .folder-count`
    );
    if (!countEl) return;
    // Show visible count depending on current filter/search
    const visibleCount = this.getVisibleCountForFolder(folderId);
    countEl.textContent = visibleCount;
    const folder = this.folders.find((f) => f.id === folderId);
    if (folder) this.fillFolderMinis(countEl.parentElement.querySelector('.folder-minis'), folder);
    // If current filter or an active search hides empty folders, toggle visibility of the folder
    // container (the folder's own one, not one of the folders it is in)
    if (this.isViewFiltered()) {
      const folderContainer = countEl.closest('.folder-container');
      if (folderContainer)
        folderContainer.style.display = this.folderHiddenByView(folderId) ? 'none' : '';
    }
  }

  reorderFolders(sourceId, targetId, insertBefore = true) {
    // Normalize ids
    sourceId = String(sourceId);
    targetId = String(targetId);
    const source = this.folders.find((f) => String(f.id) === sourceId);
    const target = this.folders.find((f) => String(f.id) === targetId);
    if (!source || !target || source === target) return;
    // Placed beside a folder, it goes where that folder is (not into a folder inside itself)
    const parentId = this.folderParentId(target);
    if (
      parentId &&
      (parentId === source.id || this.folderDescendantIds(source.id).includes(parentId))
    ) {
      return;
    }
    if (this.folderParentId(source) !== parentId) {
      if (parentId) {
        source.parentId = parentId;
        if (source.isPinned) this.setPinned(source, false);
      } else {
        delete source.parentId;
      }
      delete source.order;
    }
    // In the custom order the folders share their list with the notes
    if (this.currentSort === 'manual' && !target.isPinned) {
      this.placeInList([{ folder: source }], { folder: target }, insertBefore, parentId);
      return;
    }
    const srcIndex = this.folders.findIndex((f) => String(f.id) === sourceId);
    const tgtIndex = this.folders.findIndex((f) => String(f.id) === targetId);
    if (srcIndex === -1 || tgtIndex === -1 || srcIndex === tgtIndex) return;

    const [moved] = this.folders.splice(srcIndex, 1);
    // If removing an earlier item shifts the target index, adjust
    let insertIndex = tgtIndex;
    if (srcIndex < tgtIndex) insertIndex = insertIndex - 1;
    if (!insertBefore) insertIndex = insertIndex + 1;
    // Clamp
    insertIndex = Math.max(0, Math.min(this.folders.length, insertIndex));
    this.folders.splice(insertIndex, 0, moved);

    // Persist and refresh UI
    this.saveFolders();
    this.updateFoldersList();
  }

  // Return how many notes in a folder match current filter and search
  // Notes of a folder that are visible now; a folder whose name matches the search shows all of them
  visibleFolderNotes(folderId) {
    const searchTerm = this.currentSearchTerm();
    const folder = this.folders.find((f) => f.id === folderId);
    const nameMatches =
      !!searchTerm && !!folder && this.normalizeForSearch(folder.name).includes(searchTerm);
    return this.notes.filter(
      (note) =>
        note.folderId === folderId && this.matchesCurrentView(note, nameMatches ? '' : searchTerm)
    );
  }

  // The visible notes of a folder and of the folders inside it
  getVisibleCountForFolder(folderId) {
    return [folderId, ...this.folderDescendantIds(folderId)].reduce(
      (sum, id) => sum + this.visibleFolderNotes(id).length,
      0
    );
  }

  // Fill a folder's container: the folders inside it first, then its notes. A folder that
  // filtering leaves empty (with nothing visible in its folders either) is hidden.
  renderFolderNotes(container) {
    const folderId = container.getAttribute('data-folder-id');
    container.innerHTML = '';
    // A folder that is locked now shows nothing of what is in it
    if (this.isFolderLockedForView(folderId)) {
      const wrapper = container.closest('.folder-container');
      if (wrapper) wrapper.style.display = this.isViewFiltered() ? 'none' : '';
      return;
    }
    const filtered = this.isViewFiltered();
    const notes = this.getSortedNotes(this.visibleFolderNotes(folderId));
    // In the custom order the folders inside it stand among its notes, where they were dragged
    const items =
      this.currentSort === 'manual'
        ? this.listItems(notes, folderId)
        : [
            ...this.listedFolders(folderId).map((folder) => ({ folder })),
            ...notes.map((note) => ({ note })),
          ];
    items.forEach(({ note, folder: child }) => {
      if (note) {
        container.appendChild(this.createNoteItem(note, true));
        return;
      }
      if (filtered && this.folderHiddenByView(child.id)) return;
      const element = this.createFolderElement(child);
      container.appendChild(element);
      this.renderFolderNotes(element.querySelector('.folder-notes-container'));
    });
    const wrapper = container.closest('.folder-container');
    if (wrapper) {
      wrapper.style.display = filtered && this.folderHiddenByView(folderId) ? 'none' : '';
    }
  }

  createFolderElement(folder) {
    const container = document.createElement('div');
    container.className = 'folder-container';
    // The folder's color: its name's underline, its line and the dots of its notes
    container.style.setProperty('--folder-tone', this.toneColor(folder.color));

    const folderHeader = document.createElement('div');
    folderHeader.className = 'nav-item folder-item nav-expandable expanded';
    folderHeader.setAttribute('data-folder-id', folder.id);

    // The same count the badge shows after a move: the notes visible under the filter
    const noteCount = this.getVisibleCountForFolder(folder.id);
    // Locked now: closed, no count; a click asks its password under it
    const lockedNow = this.isFolderLockedForView(folder.id);
    folderHeader.classList.toggle('is-locked', lockedNow);

    folderHeader.innerHTML = `
            ${
              lockedNow
                ? '<i class="fas fa-lock nav-icon tone-lock" aria-hidden="true"></i>'
                : `<i class="${this.folderIconClass(folder)} nav-icon" style="color: ${this.toneColor(folder.color)}"></i>`
            }
            <span class="nav-text">${this.escapeHtml(this.folderDisplayName(folder))}</span>
            ${folder.isFavorite ? '<i class="fas fa-heart note-item-favorite tone-heart" aria-hidden="true"></i>' : ''}
            ${folder.isLocked ? `<i class="fas ${lockedNow ? 'fa-lock' : 'fa-lock-open'} folder-lock tone-lock" aria-hidden="true"></i>` : ''}
            <span class="folder-minis"></span>
            <span class="folder-count">${noteCount}</span>
            <i class="fas fa-chevron-down nav-expand"></i>
        `;

    // While it is closed its notes stand beside its name as small marks
    this.fillFolderMinis(folderHeader.querySelector('.folder-minis'), folder);

    // Create notes container for this folder
    const notesContainer = document.createElement('div');
    notesContainer.className = 'folder-notes-container';
    notesContainer.setAttribute('data-folder-id', folder.id);
    this.wireFolderNotesDrop(notesContainer);

    // Add expandable functionality - only expand/collapse, no filtering
    // Initialize expanded state from folder.expanded; while searching, a folder (shown only when
    // it holds results) is open without changing its saved state
    const chevron = folderHeader.querySelector('.nav-expand');
    if (!lockedNow && (folder.expanded || this.currentSearchTerm())) {
      folderHeader.classList.add('expanded');
      notesContainer.style.display = 'block';
      if (chevron) chevron.style.transform = 'rotate(0deg)';
    } else {
      folderHeader.classList.remove('expanded');
      notesContainer.style.display = 'none';
      if (chevron) chevron.style.transform = 'rotate(-90deg)';
    }

    folderHeader.classList.toggle('is-selected', this.selectedFolderIds.has(folder.id));
    folderHeader.classList.toggle('is-on-page', !!this.isFolderPageOf?.(folder.id));
    const setExpanded = async (expanded) => {
      folder.expanded = expanded;
      folderHeader.classList.toggle('expanded', expanded);
      if (chevron) chevron.style.transform = expanded ? 'rotate(0deg)' : 'rotate(-90deg)';
      this.animateFolderNotes(notesContainer, expanded);
      // persist the expanded state
      await this.saveFolders();
    };
    folderHeader.addEventListener('click', async (e) => {
      e.preventDefault();
      // Ctrl/Cmd+click picks the folder for a selection instead of opening it
      if (e.ctrlKey || e.metaKey) {
        this.toggleSelection('folder', folder.id);
        return;
      }
      this.clearSelection();
      if (this.isFolderLockedForView(folder.id)) {
        this.showFolderLockPage(folder);
        return;
      }
      // Its name opens its page (and the folder in the list); on that page already, it opens and
      // closes the folder as the rest of the row does. The second click of a double click that
      // opened the page does nothing: it renames
      if (this.isOnTextOf(folderHeader.querySelector('.nav-text'), e)) {
        if (e.detail > 1 && this.folderPageOpenedBy === folder.id) return;
        this.folderPageOpenedBy = null;
        if (!this.isFolderPageOf(folder.id)) {
          this.folderPageOpenedBy = folder.id;
          this.showFolderPage(folder);
          if (!folderHeader.classList.contains('expanded')) await setExpanded(true);
          return;
        }
      }
      // An opened locked folder locks again when it is closed (unless set to lock on quit)
      if (
        folder.isLocked &&
        folderHeader.classList.contains('expanded') &&
        this.settings.relockOn !== 'quit'
      ) {
        this.relockFolder(folder);
        return;
      }
      await setExpanded(!folderHeader.classList.contains('expanded'));
    });

    // Double-click renames the folder in place (its two clicks open its page, or open and close it)
    folderHeader.addEventListener('dblclick', (e) => {
      if (e.ctrlKey || e.metaKey) return;
      if (!this.isOnTextOf(folderHeader.querySelector('.nav-text'), e)) return;
      this.startRenameFolder(folder, folderHeader);
    });

    // Add right-click context menu
    folderHeader.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.showSelectionMenuIfSelected(e.clientX, e.clientY, 'folder', folder.id)) return;
      this.showFolderContextMenu(e.clientX, e.clientY, folder.id);
    });

    container.appendChild(folderHeader);
    container.appendChild(notesContainer);

    // Add drop event listeners to folder header
    // Make folder header draggable so folders can be reordered
    folderHeader.draggable = true;
    folderHeader.addEventListener('dragstart', (ev) => {
      // A pinned folder moves only among the pinned notes and folders, which are marked
      if (folder.isPinned) this.showPinZone({ folder });
      try {
        ev.dataTransfer.effectAllowed = 'move';
        // Use a dedicated mime type for folder drags to avoid colliding with note drags
        ev.dataTransfer.setData('text/folder-id', String(folder.id));
        // The notes of the root list read it during dragover, when the drag data cannot be read
        this.draggedFolderId = folder.id;
        // add a dragging class to aid styling (optional)
        folderHeader.classList.add('dragging');
      } catch (err) {
        // ignore
      }
    });
    folderHeader.addEventListener('dragend', () => {
      this.hidePinZone();
      this.draggedFolderId = null;
      folderHeader.classList.remove('dragging');
      document
        .querySelectorAll('.note-item.insert-before, .note-item.insert-after')
        .forEach((el) => el.classList.remove('insert-before', 'insert-after'));
      // remove any drag-over / insert indicator classes left behind
      document
        .querySelectorAll(
          '.folder-item.drag-over, .folder-item.insert-before, .folder-item.insert-after, .default-folder.drag-over, .default-folder.insert-before, .default-folder.insert-after'
        )
        .forEach((el) => el.classList.remove('drag-over', 'insert-before', 'insert-after'));
    });
    folderHeader.addEventListener('dragover', (e) => {
      e.preventDefault();
      // This row decides; the lists around it (a parent folder's notes, the pinned section) not
      e.stopPropagation();
      const isFolderDrag = this.isDraggingFolder(e);

      // decide whether insertion would be before or after based on cursor position
      // but use the entire folder container (header + notes) so we don't allow inserting between header and its notes
      const containerRect = container.getBoundingClientRect();
      const headerRect = folderHeader.getBoundingClientRect();
      const edgeThreshold = Math.max(6, Math.min(12, headerRect.height / 4));

      const nearTop = e.clientY - containerRect.top <= edgeThreshold;
      const nearBottom = containerRect.bottom - e.clientY <= edgeThreshold;

      const siblings = Array.from(
        folderHeader.parentElement.querySelectorAll('.folder-item, .default-folder')
      );

      // find the currently dragging folder element (if any) and avoid setting insertion classes on it
      const draggingEl = document.querySelector('.folder-item.dragging, .default-folder.dragging');
      if (folderHeader === draggingEl) {
        // If hovering over the element being dragged, clear any insertion cues and do nothing
        folderHeader.classList.remove('drag-over', 'insert-before', 'insert-after');
        return;
      }

      // A pinned note or folder goes beside this one only if it is pinned too (and in its group)
      const pinned = this.pinnedDragItem();
      const besideAllowed = pinned ? this.canPlaceAmongPinned(pinned, { folder }) : true;
      // For a dragged note: the top or bottom quarter of the row places it beside (pinned ones)
      const headerEdge =
        e.clientY < headerRect.top + headerRect.height / 4
          ? 'before'
          : e.clientY > headerRect.bottom - headerRect.height / 4
            ? 'after'
            : null;

      // A pinned note or folder goes before or after a pinned one of its group; a pinned note in
      // the middle of a folder's row goes into that folder
      if (pinned) {
        const edge = isFolderDrag ? (nearTop ? 'before' : nearBottom ? 'after' : null) : headerEdge;
        if (pinned.note && (!edge || !besideAllowed)) {
          folderHeader.classList.remove('insert-before', 'insert-after');
          folderHeader.classList.toggle('drag-over', pinned.note.folderId !== folder.id);
          return;
        }
        const allowed = besideAllowed && !!edge;
        folderHeader.classList.remove('drag-over');
        folderHeader.classList.toggle('insert-before', allowed && edge === 'before');
        folderHeader.classList.toggle('insert-after', allowed && edge === 'after');
        if (!allowed) e.dataTransfer.dropEffect = 'none';
        return;
      }

      if (isFolderDrag) {
        // Near the top or bottom edge of the whole folder: a thin line where it goes beside it.
        // In the middle of the folder's row: it goes into this folder (not into itself or into a
        // folder inside it).
        folderHeader.classList.remove('drag-over');
        if ((nearTop || nearBottom) && !besideAllowed) {
          folderHeader.classList.remove('insert-before', 'insert-after');
        } else if (nearTop) {
          folderHeader.classList.add('insert-before');
          folderHeader.classList.remove('insert-after');
        } else if (nearBottom) {
          folderHeader.classList.add('insert-after');
          folderHeader.classList.remove('insert-before');
        } else {
          folderHeader.classList.remove('insert-before', 'insert-after');
          if (this.canNestFolder(this.draggedFolderId, folder.id)) {
            folderHeader.classList.add('drag-over');
          }
        }

        siblings.forEach((s) => {
          if (s !== folderHeader && s !== draggingEl) {
            s.classList.remove('insert-before', 'insert-after', 'drag-over');
          }
        });
      } else if (this.noteGoesBesideFolder(folder, folderHeader, e)) {
        // A note at the top edge of a folder's row (or the bottom one of a closed folder): it
        // goes before or after the folder, in the list the folder is in
        const edge = this.noteGoesBesideFolder(folder, folderHeader, e);
        folderHeader.classList.remove('drag-over');
        folderHeader.classList.toggle('insert-before', edge === 'before');
        folderHeader.classList.toggle('insert-after', edge === 'after');
      } else {
        // For other drags (notes), preserve the previous behavior: show dashed border and no insertion line
        folderHeader.classList.add('drag-over');
        folderHeader.classList.remove('insert-before', 'insert-after');
        siblings.forEach((s) => {
          if (s !== folderHeader && s !== draggingEl) {
            s.classList.remove('insert-before', 'insert-after');
          }
        });
      }
    });

    folderHeader.addEventListener('dragleave', () => {
      folderHeader.classList.remove('drag-over', 'insert-before', 'insert-after');
    });

    folderHeader.addEventListener('drop', (e) => {
      e.preventDefault();
      // Handled here only: a parent folder's list or the pinned section would move it again
      e.stopPropagation();
      folderHeader.classList.remove('drag-over');
      // First check for folder reorder payload
      const draggedFolderId = e.dataTransfer.getData('text/folder-id');
      if (draggedFolderId) {
        const sourceId = String(draggedFolderId);
        const targetId = String(folder.id);
        // If the dragged folder is the same DOM element as the target, ignore
        const draggingEl = document.querySelector(
          '.folder-item.dragging, .default-folder.dragging'
        );
        const targetEl = folderHeader;
        if (
          draggingEl &&
          (draggingEl === targetEl ||
            (String(draggingEl.getAttribute('data-folder-id')) === sourceId &&
              String(targetEl.getAttribute('data-folder-id')) === sourceId))
        ) {
          // cleanup and ignore
          folderHeader.classList.remove('drag-over', 'insert-before', 'insert-after');
          return;
        }

        if (sourceId !== targetId) {
          // Determine whether to insert before or after based on mouse position relative to the whole container
          const containerRect = container.getBoundingClientRect();
          const headerRect = folderHeader.getBoundingClientRect();
          const edgeThreshold = Math.max(6, Math.min(12, headerRect.height / 4));
          const nearTop = e.clientY - containerRect.top <= edgeThreshold;
          const nearBottom = containerRect.bottom - e.clientY <= edgeThreshold;

          // A drop in the middle of the folder's row puts the dragged folder into this one
          if (!nearTop && !nearBottom) {
            folderHeader.classList.remove('drag-over', 'insert-before', 'insert-after');
            if (this.canNestFolder(sourceId, targetId) && !this.pinnedDragItem()) {
              this.moveFolder(sourceId, targetId);
            }
            return;
          }
          const insertBefore = nearTop;

          // cleanup visual classes
          folderHeader.classList.remove('drag-over', 'insert-before', 'insert-after');
          // A pinned folder goes beside another pinned one only
          const pinned = this.pinnedDragItem();
          if (pinned) {
            if (this.canPlaceAmongPinned(pinned, { folder })) {
              this.placeAmongPinned(pinned, { folder }, insertBefore);
            }
            return;
          }
          this.reorderFolders(sourceId, targetId, insertBefore);
        }
        return;
      }

      // A pinned note at the edge of a pinned folder goes before or after it
      const pinnedNote = this.pinnedDragItem();
      if (pinnedNote && this.canPlaceAmongPinned(pinnedNote, { folder })) {
        const rect = folderHeader.getBoundingClientRect();
        if (e.clientY < rect.top + rect.height / 4 || e.clientY > rect.bottom - rect.height / 4) {
          folderHeader.classList.remove('insert-before', 'insert-after');
          this.placeAmongPinned(pinnedNote, { folder }, e.clientY < rect.top + rect.height / 2);
          return;
        }
      }

      // At the edge of the row: before or after this folder
      const edge = this.noteGoesBesideFolder(folder, folderHeader, e);
      if (edge) {
        folderHeader.classList.remove('insert-before', 'insert-after');
        this.placeNotesBesideFolder(
          this.draggedNoteIds(this.draggedNoteId),
          folder,
          edge === 'before'
        );
        return;
      }

      // Otherwise a note (or the selected notes) was dropped onto this folder
      const noteId = this.draggedNoteId || e.dataTransfer.getData('text/plain');
      if (noteId) this.moveNotesToFolder(this.draggedNoteIds(noteId), folder.id);
    });

    return container;
  }

  // Whether a dragged note (not pinned) placed here goes before or after this folder instead of
  // into it: the top quarter of an unpinned folder's row, or the bottom quarter when the folder
  // is closed (an open one has its own notes under it). 'before', 'after' or null.
  noteGoesBesideFolder(folder, header, e) {
    if (!this.draggedNoteId || this.draggedFolderId || folder.isPinned || this.pinnedDragItem())
      return null;
    const dragged = this.notes.find((n) => n.id === this.draggedNoteId);
    if (!dragged || dragged.isArchived) return null;
    const rect = header.getBoundingClientRect();
    if (e.clientY < rect.top + rect.height / 4) return 'before';
    if (!header.classList.contains('expanded') && e.clientY > rect.bottom - rect.height / 4)
      return 'after';
    return null;
  }

  // The notes a drag moves: the whole selection when the dragged note is part of it
  // Pinned notes in the selection stay where they are
  // A note dragged over the space of an open folder's list (between its notes, or at their left):
  // it goes before or after the nearest note there, into the folder. Without this the drop fell
  // to the section under it (in the pinned section: pinned at the top level, not in the folder).
  wireFolderNotesDrop(container) {
    const nearest = (e) => {
      // Its notes, and its folders (each whole, with what is open in it)
      const rows = [...container.children].filter((el) =>
        el.matches('.note-item[data-note-id], .folder-container')
      );
      let best = null;
      rows.forEach((row) => {
        if (row.style.display === 'none') return;
        const r = row.getBoundingClientRect();
        const d =
          e.clientY < r.top ? r.top - e.clientY : e.clientY > r.bottom ? e.clientY - r.bottom : 0;
        if (!best || d < best.d) best = { row, d, before: e.clientY < r.top + r.height / 2 };
      });
      return best;
    };
    const clear = () =>
      container
        .querySelectorAll('.insert-before, .insert-after')
        .forEach((el) => el.classList.remove('insert-before', 'insert-after'));
    const usable = () => {
      if (!this.draggedNoteId || this.pinnedDragItem?.()) return false;
      const dragged = this.notes.find((n) => n.id === this.draggedNoteId);
      return !!dragged && !dragged.isArchived;
    };
    container.addEventListener('dragover', (e) => {
      if (!usable() || e.target.closest('.note-item, .folder-item')) return;
      const spot = nearest(e);
      if (!spot || spot.row.dataset.noteId === this.draggedNoteId) return;
      e.preventDefault();
      e.stopPropagation();
      clear();
      // A folder shows the line on its row
      const mark = spot.row.matches('.folder-container') ? spot.row.firstElementChild : spot.row;
      mark.classList.add(spot.before ? 'insert-before' : 'insert-after');
    });
    container.addEventListener('dragleave', (e) => {
      if (!container.contains(e.relatedTarget)) clear();
    });
    container.addEventListener('drop', (e) => {
      if (!usable() || e.target.closest('.note-item, .folder-item')) return;
      const spot = nearest(e);
      clear();
      if (!spot || spot.row.dataset.noteId === this.draggedNoteId) return;
      e.preventDefault();
      e.stopPropagation();
      const ids = this.draggedNoteIds(this.draggedNoteId);
      if (spot.row.matches('.folder-container')) {
        const folder = this.folders.find(
          (f) => f.id === spot.row.firstElementChild.dataset.folderId
        );
        if (folder) this.placeNotesBesideFolder(ids, folder, spot.before);
        return;
      }
      if (!ids.includes(spot.row.dataset.noteId))
        this.reorderNote(ids, spot.row.dataset.noteId, spot.before);
    });
  }

  draggedNoteIds(noteId) {
    if (!(this.selectedNoteIds.has(noteId) && this.selectedNoteIds.size > 1)) return [noteId];
    return [...this.selectedNoteIds].filter(
      (id) => id === noteId || !this.notes.find((n) => n.id === id)?.isPinned
    );
  }

  async moveNoteToFolder(noteId, folderId) {
    return this.moveNotesToFolder([noteId], folderId);
  }

  // Move notes into a folder (null: the root list)
  async moveNotesToFolder(noteIds, folderId) {
    const targetFolderId = folderId || null;
    if (this.blockedByFolderLock(targetFolderId)) return;
    const notes = this.notes.filter(
      (n) => noteIds.includes(n.id) && (n.folderId || null) !== targetFolderId
    );
    if (!notes.length) return;
    const note = notes[0];

    notes.forEach((n) => {
      n.folderId = targetFolderId;
      // Its custom place belonged to the other list; it starts at the top of the new one
      delete n.order;
    });

    try {
      await this.saveNotes();

      this.updateNotesList();
      this.updateFoldersList();
    } catch (error) {
      console.error('Moving the note failed:', error);
      // Fallback: ensure consistent UI by falling back to full updates
      this.updateNotesList();
      this.updateFoldersList();
    }

    const folderName = !folderId
      ? i18n.t('nav.notes')
      : this.folders.find((f) => f.id === folderId)?.name || i18n.t('messages.unknownFolder');
    const noteTitle = this.displayTitle(note);
    this.showNotification(
      notes.length > 1
        ? i18n.t('selection.moved', { count: notes.length, folder: folderName })
        : i18n.t('messages.noteMovedToFolder', { title: noteTitle, folder: folderName }),
      'success'
    );
    this.markSelection();
  }

  updateSpecificFolder(folderId) {
    const container = document.querySelector(
      `.folder-notes-container[data-folder-id="${folderId}"]`
    );
    if (container) this.renderFolderNotes(container);
  }

  // Open or close a folder's notes with a short height and fade transition
  animateFolderNotes(el, expand) {
    clearTimeout(el._folderAnimTimer);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finish = () => {
      el.style.height = '';
      el.style.opacity = '';
      el.style.overflow = '';
      el.style.transition = '';
      el.style.display = expand ? 'block' : 'none';
    };
    if (reduce) {
      finish();
      return;
    }
    el.style.display = 'block';
    el.style.overflow = 'hidden';
    const full = el.scrollHeight;
    const start = expand ? 0 : el.getBoundingClientRect().height;
    el.style.transition = 'none';
    el.style.height = start + 'px';
    el.style.opacity = expand ? '0' : '1';
    void el.offsetHeight; // apply the start values before transitioning
    el.style.transition = 'height 200ms ease, opacity 200ms ease';
    el.style.height = (expand ? full : 0) + 'px';
    el.style.opacity = expand ? '1' : '0';
    el._folderAnimTimer = setTimeout(finish, 220);
  }

  async togglePinFolders(folderIds) {
    // Only folders at the top of the list are pinned
    const folders = this.folders.filter((f) => folderIds.includes(f.id) && !this.folderParentId(f));
    if (!folders.length) return;
    const value = !folders.every((f) => f.isPinned);
    // No more than the pin limit (notes and folders together)
    if (value && !this.canPinMore(folders.filter((f) => !f.isPinned).length)) return;
    folders.forEach((f) => {
      this.setPinned(f, value);
    });
    await this.saveFolders();
    this.updateFoldersList();
    this.markSelection();
    this.showNotification(
      i18n.t(value ? 'folders.pinned' : 'folders.unpinned', { count: folders.length }),
      'success'
    );
  }

  // Context menu functions
  showFolderContextMenu(x, y, folderId) {
    this.hideNoteContextMenu();
    this.hideSelectionMenu?.();
    this.hideListContextMenu?.();
    this.selectedFolderId = folderId;
    const folder = this.folders.find((f) => f.id === folderId);
    const favItem = document.getElementById('favoriteFolderMenuItem');
    if (favItem) {
      favItem.querySelector('span').textContent = i18n.t(
        folder?.isFavorite ? 'messages.removeFromFavorites' : 'messages.addToFavorites'
      );
    }
    if (this.pinFolderMenuItem) {
      this.pinFolderMenuItem.querySelector('span').textContent = i18n.t(
        folder?.isPinned ? 'folders.unpin' : 'folders.pin'
      );
      // Only a folder at the top of the list can be pinned
      this.pinFolderMenuItem.hidden = !!(folder && this.folderParentId(folder));
    }
    this.updateFolderLockMenu(folder);
    this.positionMenu(this.contextMenu, x, y);
  }

  // A favorite folder shows in the favorites with all that is in it
  async toggleFolderFavorite(folder) {
    folder.isFavorite = !folder.isFavorite;
    if (!folder.isFavorite) delete folder.isFavorite;
    await this.saveFolders();
    this.updateFoldersList();
    this.showNotification(
      i18n.t(folder.isFavorite ? 'messages.folderFavorited' : 'messages.folderUnfavorited', {
        name: this.folderDisplayName(folder),
      }),
      'success'
    );
  }

  hideContextMenu() {
    this.contextMenu.classList.add('hidden');
    this.selectedFolderId = null;
  }

  deleteSelectedFolder() {
    if (!this.selectedFolderId) return;

    const folder = this.folders.find((f) => f.id === this.selectedFolderId);
    if (!folder) return;
    // A locked folder is opened before it can be deleted
    // (and so is a locked folder inside it)
    if (this.blockedByFolderLock(folder.id) || this.blockedByLockedSubfolder(folder.id)) {
      this.hideContextMenu();
      return;
    }

    // The notes in this folder and in the folders inside it (they are deleted with it); a locked
    // note that is not open is not deleted: it stays, in the root list
    const inside = new Set([folder.id, ...this.folderDescendantIds(folder.id)]);
    const notesInFolder = this.notes.filter((note) => note.folderId && inside.has(note.folderId));
    const lockedCount = notesInFolder.filter((note) => this.isNoteLockedForView(note)).length;
    const noteCount = notesInFolder.length - lockedCount;

    const message = [
      `"${folder.name}" ${
        noteCount > 0
          ? i18n.t('messages.confirmDeleteFolderWithNotes', { count: noteCount })
          : i18n.t('messages.confirmDeleteFolder')
      }`,
      noteCount > 0 ? i18n.t('trash.selectionHint') : null,
      lockedCount > 0 ? i18n.t('messages.folderLockedNotesKept', { count: lockedCount }) : null,
    ]
      .filter(Boolean)
      .join(' ');

    // Store folderId locally before hiding context menu
    const folderIdToDelete = this.selectedFolderId;

    this.hideContextMenu();
    // Its notes go to the deleted notes, unless they are deleted for good
    this.showConfirm(
      message,
      (forGood) => {
        // Locked notes of the folder stay, in the root list
        const { kept, blocked } = this.removeNotesAndFolders([], [folderIdToDelete], {
          permanent: forGood,
        });
        if (kept || blocked) return;
        this.showNotification(i18n.t('messages.folderDeleted', { name: folder.name }), 'success');
      },
      {
        option: noteCount > 0 ? i18n.t('trash.deleteForGoodOption') : undefined,
        title: i18n.t('trash.deleteFolderTitle'),
        confirmLabel: i18n.t('buttons.delete'),
      }
    );
  }

  openFolderColorModal() {
    if (!this.selectedFolderId) return;
    const folder = this.folders.find((f) => f.id === this.selectedFolderId);
    if (!folder) return;
    // Prefill modal input with current folder color
    if (this.folderColorInput) this.folderColorInput.value = folder.color || '#3B82F6';
    // Remember the target folder; the context menu clears selectedFolderId when it closes
    this.colorModalFolderId = folder.id;
    this.showModal(this.folderColorModal);
  }

  applySelectedFolderColor(color) {
    const folderId = this.colorModalFolderId || this.selectedFolderId;
    if (!folderId) return;
    const folder = this.folders.find((f) => f.id === folderId);
    if (!folder) return;
    folder.color = color;
    // Persist the color change
    this.saveFolders();
    // Update only the folder header icon in the DOM to avoid re-rendering the entire notes list
    this.updateFolderColorInDOM(folderId, color);
    this.applyNoteAccent();
    // The open note in this folder takes the new color at once (its folder tag and its top)
    const note = this.currentNote;
    if (note && note.folderId === folderId && this.isViewerOpen?.()) {
      this.renderViewerPlace(note, new Date(note.updatedAt || note.createdAt));
    }
    this.refreshFolderPage();
    this.refreshNoteGraph();
    this.showNotification(i18n.t('messages.folderColorUpdated'), 'success');
    this.colorModalFolderId = null;
  }

  updateFolderColorInDOM(folderId, color) {
    try {
      // Update all folder header icons for this folder id (force priority to override CSS rules)
      const headers = document.querySelectorAll(`.folder-item[data-folder-id="${folderId}"]`);
      headers.forEach((header) => {
        // Its line, its name's underline and the dots of its notes follow it
        header.closest('.folder-container')?.style.setProperty('--folder-tone', color);
        // A locked folder shows its lock in the lock color, not its own color
        const icons = header.querySelectorAll('.nav-icon:not(.fa-lock)');
        icons.forEach((icon) => {
          try {
            // set with priority to override any stylesheet rules
            icon.style.setProperty('color', color, 'important');
            icon.style.opacity = '';
          } catch (e) {
            icon.style.color = color;
          }
        });
      });
    } catch (e) {
      // fallback: if DOM update fails, do full refresh
      this.updateFoldersList();
      this.updateFolderNotes();
    }
  }

  // Folder dialogs, the folder context menu and dropping notes back to the root list
  setupFolderEvents() {
    // Folder control buttons
    this.addFolderBtn?.addEventListener('click', () => this.showFolderModal());

    this.createFolderBtn?.addEventListener('click', () => this.acceptPencilBox());

    this.cancelFolderBtn?.addEventListener('click', () => this.hideFolderModal());

    // Context menu
    this.changeFolderColorMenuItem?.addEventListener('click', () => this.openFolderColorModal());

    this.renameFolderMenuItem?.addEventListener('click', () => this.renameSelectedFolder());

    this.newNoteInFolderMenuItem?.addEventListener('click', () => {
      if (this.selectedFolderId) this.askNewNote({ folderId: this.selectedFolderId });
    });

    this.newSubfolderMenuItem?.addEventListener('click', () => {
      if (this.selectedFolderId) this.showFolderModal(this.selectedFolderId);
    });

    document.getElementById('favoriteFolderMenuItem')?.addEventListener('click', () => {
      const folder = this.folders.find((f) => f.id === this.selectedFolderId);
      this.hideContextMenu();
      if (folder) this.toggleFolderFavorite(folder);
    });

    this.pinFolderMenuItem?.addEventListener('click', () => {
      if (this.selectedFolderId) this.togglePinFolders([this.selectedFolderId]);
    });

    this.deleteFolderMenuItem?.addEventListener('click', () => this.deleteSelectedFolder());

    // Folder color modal handlers
    this.saveFolderColorBtn?.addEventListener('click', () => {
      const color = this.folderColorInput.value;
      this.applySelectedFolderColor(color);
      this.hideModal(this.folderColorModal);
    });

    this.cancelFolderColorBtn?.addEventListener('click', () => {
      this.hideModal(this.folderColorModal);
    });

    this.closeFolderColorModal?.addEventListener('click', () => {
      this.hideModal(this.folderColorModal);
    });

    // Hide context menu when clicking elsewhere
    document.addEventListener('click', () => this.hideContextMenu());

    // Taking a note out of its folder: drop it anywhere in the sidebar list outside the folders.
    // Only a note that is in a folder can be dropped there; the root list shows where it goes.
    const notesListContainer = document.getElementById('notesListContainer');
    const area = this.sidebarContent;
    if (notesListContainer && area) {
      // The dragged notes, if any of them is in a folder
      const draggedFolderNote = (e) => {
        if (this.pinnedDragItem()) return null;
        if (this.isDraggingFolder(e) || e.target.closest('.folder-container')) return null;
        if (!this.draggedNoteId) return null;
        const ids = this.draggedNoteIds(this.draggedNoteId);
        return this.notes.some((n) => ids.includes(n.id) && n.folderId) ? ids : null;
      };

      // A folder in another one, dragged outside every folder: it goes to the top of the list
      const draggedSubfolder = (e) => {
        if (!this.isDraggingFolder(e) || e.target.closest('.folder-container')) return null;
        const folder = this.folders.find((f) => f.id === this.draggedFolderId);
        return folder && this.folderParentId(folder) ? folder : null;
      };

      area.addEventListener('dragover', (e) => {
        if (draggedSubfolder(e)) {
          e.preventDefault();
          notesListContainer.dataset.dropLabel = i18n.t('folders.dropToTop');
          notesListContainer.classList.add('drag-over');
          return;
        }
        if (!draggedFolderNote(e)) {
          notesListContainer.classList.remove('drag-over');
          return;
        }
        e.preventDefault();
        notesListContainer.dataset.dropLabel = i18n.t('messages.dropOutsideFolders');
        notesListContainer.classList.add('drag-over');
      });

      area.addEventListener('dragleave', (e) => {
        if (!area.contains(e.relatedTarget)) notesListContainer.classList.remove('drag-over');
      });

      area.addEventListener('drop', (e) => {
        notesListContainer.classList.remove('drag-over');
        const subfolder = draggedSubfolder(e);
        if (subfolder) {
          e.preventDefault();
          this.moveFolder(subfolder.id, null);
          return;
        }
        const ids = draggedFolderNote(e);
        if (!ids) return;
        e.preventDefault();
        this.moveNotesToFolder(ids, null);
      });
    }
  }
}
