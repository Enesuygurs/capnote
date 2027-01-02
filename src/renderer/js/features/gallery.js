// The gallery: every picture in the notes that are not locked, newest note first. A click shows
// the picture large; the note's name under it opens the note.

import { i18n } from '../i18n.js';

// A photo of the empty gallery: the sun over three ridges, colored in CSS
const PHOTO =
  '<svg viewBox="0 0 160 110" preserveAspectRatio="none"><circle cx="46" cy="36" r="12"/><path d="M0 78C30 74 44 48 66 50S104 76 124 62 150 56 160 62V110H0Z"/><path d="M0 90C20 88 32 58 52 60S84 88 104 80 140 66 160 82V110H0Z"/><path d="M0 100C24 96 40 84 60 88S110 104 160 94V110H0Z"/></svg>';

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
      // Three photos of the day's scenes, what the page is for and a way to start
      const photos = ['morning', 'afternoon', 'evening']
        .map((part) => `<span class="gallery-photo" data-part="${part}">${PHOTO}</span>`)
        .join('');
      grid.innerHTML = `<div class="empty-state empty-state-large gallery-empty"><div class="gallery-photos" aria-hidden="true">${photos}</div><h3></h3><p></p><button type="button" class="btn-tinted btn-small"><i class="fas fa-pen-to-square"></i> <span></span></button></div>`;
      grid.querySelector('h3').textContent = i18n.t('gallery.empty');
      grid.querySelector('p').textContent = i18n.t('gallery.emptyHint');
      grid.querySelector('button span').textContent = i18n.t('gallery.createNote');
      grid.querySelector('button').addEventListener('click', () => this.createNewNote());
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
