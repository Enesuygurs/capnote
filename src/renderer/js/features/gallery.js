// The gallery: every picture in the notes that are not locked, newest note first. A click shows
// the picture large; the note's name under it opens the note.

import { i18n } from '../i18n.js';

export class GalleryFeature {
  // The pictures of one note, in the order they are in it
  noteImageSources(note) {
    const content = note.content || '';
    if (note.isMarkdown) {
      return [...content.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)>?[^)]*\)/g)].map((m) => m[1]);
    }
    if (!/<img/i.test(content)) return [];
    const doc = new DOMParser().parseFromString(content, 'text/html');
    return [...doc.querySelectorAll('img[src]')].map((img) => img.getAttribute('src'));
  }

  galleryItems() {
    return this.notes
      .filter((note) => !note.isLocked && !note.isArchived && !this.isNoteHiddenByFolderLock(note))
      .sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt))
      .flatMap((note) =>
        this.noteImageSources(note)
          .filter((src) => /^(capnote-file:|data:image\/|https?:|file:)/i.test(src))
          .map((src) => ({ note, src }))
      );
  }

  showGalleryScreen() {
    this.showScreen('gallery');
    this.renderGallery();
  }

  renderGallery() {
    const grid = document.getElementById('galleryGrid');
    if (!grid) return;
    const items = this.galleryItems();
    const count = document.getElementById('galleryCount');
    if (count)
      count.textContent = items.length ? i18n.t('gallery.count', { count: items.length }) : '';
    grid.replaceChildren();
    if (!items.length) {
      grid.appendChild(
        this.emptyPage('fa-images', i18n.t('gallery.empty'), i18n.t('gallery.emptyHint'), [
          {
            icon: 'fa-pen-to-square',
            label: i18n.t('gallery.createNote'),
            run: () => this.createNewNote(),
          },
        ])
      );
      return;
    }
    const shown = [];
    items.forEach(({ note, src }) => {
      const tile = document.createElement('figure');
      tile.className = 'gallery-tile';
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.decoding = 'async';
      img.alt = '';
      img.src = src;
      img.addEventListener('error', () => tile.remove(), { once: true });
      const caption = document.createElement('figcaption');
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'gallery-note';
      open.title = i18n.t('gallery.openNote');
      open.innerHTML = '<i></i><span></span>';
      this.paintNoteIcon(open.querySelector('i'), note);
      open.querySelector('span').textContent = this.displayTitle(note);
      open.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openNote(note);
      });
      caption.appendChild(open);
      tile.append(img, caption);
      const item = { note, src, el: img };
      shown.push(item);
      tile.addEventListener('click', () => {
        // Without those that could not be shown
        const pictures = shown.filter(({ el }) => el.isConnected);
        this.openPictureView(pictures, pictures.indexOf(item), { gallery: true });
      });
      grid.appendChild(tile);
    });
  }

  setupGallery() {
    document
      .getElementById('railGalleryBtn')
      ?.addEventListener('click', () => this.showGalleryScreen());
  }
}
