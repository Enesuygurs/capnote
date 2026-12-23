// The settings page: its contents list follows the scroll, and its search shows only the settings
// found, the words gone over with a highlighter.

import { i18n } from '../i18n.js';

// Letters are compared without case and Turkish marks, one for one, so a place found in the
// compared text is the same place in the text itself
const PLAIN = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };
const fold = (text) =>
  [...text]
    .map((letter) => {
      const low = letter.toLocaleLowerCase('tr');
      return PLAIN[low] || (low.length === 1 ? low : letter);
    })
    .join('');

// How far under the page's top a heading counts as reached
const READING_LINE = 110;

export class SettingsPageFeature {
  setupSettingsPage() {
    const page = this.settingsModal;
    if (!page) return;
    this.settingsScroll = page.querySelector('.settings-scroll');
    this.settingsTabs = [...page.querySelectorAll('.settings-tab')];
    this.settingsGroups = this.settingsTabs.map((tab) =>
      page.querySelector(`.settings-tab-content[data-content="${tab.dataset.tab}"]`)
    );
    this.settingsSearchInput = document.getElementById('settingsSearchInput');

    // The rail marks the page while it is open, however it is closed
    const settingsNav = document.getElementById('settingsNav');
    new MutationObserver(() => {
      const open = !page.classList.contains('hidden');
      document.body.classList.toggle('settings-open', open);
      settingsNav?.classList.toggle('active', open);
      if (!open) this.closeSelectMenu?.();
    }).observe(page, { attributes: true, attributeFilter: ['class'] });
    // The rail beside it goes to the other pages: the settings make way. The page they were opened
    // over is on screen again at once (its own button would show or hide the notes panel)
    document.getElementById('appRail')?.addEventListener(
      'click',
      (e) => {
        const item = e.target.closest('button');
        if (!item || page.classList.contains('hidden') || item === settingsNav) return;
        if (item.id === 'railQuickNoteBtn') return;
        this.hideModal(page);
        const screens = item.dataset.screens?.split(' ') || [];
        if (!screens.includes(this.currentScreen)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
      },
      true
    );

    this.settingsTabs.forEach((tab, i) => {
      tab.addEventListener('click', () => this.goToSettingsGroup(i));
    });
    this.settingsScroll.addEventListener('scroll', () => this.followSettingsScroll(), {
      passive: true,
    });
    // Scrolling by hand: the contents follow again (after a jump they keep the group chosen)
    ['wheel', 'pointerdown', 'keydown'].forEach((type) =>
      this.settingsScroll.addEventListener(
        type,
        (e) => {
          if (!e.target.closest?.('.settings-tab')) this.settingsJump = false;
        },
        { passive: true }
      )
    );
    window.addEventListener('resize', () => this.placeSettingsPen());

    // A click on a switch's words turns it
    page.addEventListener('click', (e) => {
      const info = e.target.closest('.setting-info');
      const toggle = info?.parentElement.querySelector(':scope > .toggle-switch input');
      if (toggle && !toggle.disabled) toggle.click();
    });

    this.settingsSearchInput.addEventListener('input', () => this.filterSettings());
    const clear = () => {
      this.settingsSearchInput.value = '';
      this.filterSettings();
      this.settingsSearchInput.focus();
    };
    document.getElementById('settingsSearchClear').addEventListener('click', (e) => {
      e.preventDefault();
      clear();
    });
    page.querySelector('.settings-none button').addEventListener('click', clear);
    // Escape empties the search first, then closes the page; Ctrl+F goes to the search
    document.addEventListener(
      'keydown',
      (e) => {
        if (page.classList.contains('hidden')) return;
        // An open list of choices closes on its own
        if (this.openSelect) {
          if (e.key !== 'Escape') return;
          e.preventDefault();
          e.stopPropagation();
          this.closeSelectMenu({ focusTrigger: true });
          return;
        }
        const above = [...document.querySelectorAll('.modal:not(.hidden)')].some((m) => m !== page);
        if (above) return;
        if (e.key === 'Escape' && this.settingsSearchInput.value) {
          e.preventDefault();
          e.stopPropagation();
          clear();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
          e.preventDefault();
          e.stopPropagation();
          this.settingsSearchInput.focus();
          this.settingsSearchInput.select();
        }
      },
      true
    );
    // Another language: the words found are looked for again in the new texts
    i18n.subscribe(() => this.filterSettings({ keepPlace: true }));
  }

  // Opened: at its top, with no search left from the last time
  openSettingsPage() {
    this.settingsSearchInput.value = '';
    this.filterSettings();
  }

  goToSettingsGroup(index) {
    const group = this.settingsGroups[index];
    const scroll = this.settingsScroll;
    this.settingsJump = true;
    this.markSettingsGroup(index);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scroll.scrollTo({
      top:
        scroll.scrollTop +
        group.getBoundingClientRect().top -
        scroll.getBoundingClientRect().top -
        28,
      behavior: calm ? 'auto' : 'smooth',
    });
    // Its line is drawn again
    const title = group.querySelector('.settings-title');
    title.classList.remove('is-drawn');
    void title.offsetWidth;
    title.classList.add('is-drawn');
  }

  markSettingsGroup(index) {
    this.settingsTabs.forEach((tab, i) => {
      tab.classList.toggle('active', i === index);
      if (i === index) tab.setAttribute('aria-current', 'true');
      else tab.removeAttribute('aria-current');
      this.settingsGroups[i].classList.toggle('active', i === index);
    });
    this.placeSettingsPen();
  }

  // The pen line under the group's name in the contents
  placeSettingsPen() {
    const pen = this.settingsModal.querySelector('.settings-tabs-pen');
    const tab = this.settingsTabs.find((t) => t.classList.contains('active'));
    pen.hidden = !tab;
    if (!tab) return;
    pen.style.transform = `translateY(${tab.offsetTop}px)`;
    pen.style.width = `${tab.firstElementChild.offsetWidth}px`;
  }

  // The group being read: the last one whose heading passed the reading line, the last at the end
  followSettingsScroll() {
    if (this.settingsJump) return;
    const shown = this.settingsGroups.filter((group) => !group.hidden);
    const scroll = this.settingsScroll;
    const line = scroll.getBoundingClientRect().top + READING_LINE;
    let at = shown[0];
    shown.forEach((group) => {
      if (group.getBoundingClientRect().top <= line) at = group;
    });
    if (scroll.scrollTop > 0 && scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 4)
      at = shown.at(-1);
    this.markSettingsGroup(this.settingsGroups.indexOf(at));
  }

  // Goes over each place of the term in an element holding only text; true when there is one
  markSettingsText(el, term) {
    if (!el) return false;
    const text = el.textContent;
    if (el.querySelector('mark')) el.textContent = text;
    if (!term) return false;
    const plain = fold(text);
    let at = plain.indexOf(term);
    if (at < 0) return false;
    const parts = [];
    let from = 0;
    for (; at >= 0; at = plain.indexOf(term, from)) {
      const mark = document.createElement('mark');
      mark.textContent = text.slice(at, at + term.length);
      parts.push(text.slice(from, at), mark);
      from = at + term.length;
    }
    el.replaceChildren(...parts, text.slice(from));
    return true;
  }

  // What a row offers besides its words: a list's choices, the colors, the themes, the keys
  settingChoices(row) {
    const keys = [...row.querySelectorAll('kbd')].map((k) => k.textContent);
    if (keys.length) return [keys.join(' '), keys.join('+')];
    return [
      ...[...row.querySelectorAll('option')].map((o) => o.textContent.trim()),
      ...[...row.querySelectorAll('.swatch-btn')].map((b) => b.title),
      ...[...row.querySelectorAll('.theme-choice-name, button.btn-small')].map((b) =>
        b.textContent.trim()
      ),
    ];
  }

  // Only the settings with the search in them: in their words, in their choices (told after the
  // description), or all of a section or group whose name has it
  filterSettings({ keepPlace = false } = {}) {
    const input = this.settingsSearchInput;
    if (!input) return;
    const page = this.settingsModal;
    const term = fold(input.value.trim());
    let total = 0;
    this.settingsGroups.forEach((group, i) => {
      let inGroup = 0;
      const wholeGroup = this.markSettingsText(group.querySelector('.settings-title span'), term);
      group.querySelectorAll('.settings-section').forEach((section) => {
        let inSection = 0;
        const named = [
          this.markSettingsText(section.querySelector('.section-label'), term),
          this.markSettingsText(section.querySelector('.settings-section-desc'), term),
        ].some(Boolean);
        section.querySelectorAll('.setting-item').forEach((row) => {
          row.querySelector('.setting-option-found')?.remove();
          const small = row.querySelector('.setting-info small');
          const found = [
            this.markSettingsText(
              row.querySelector('.setting-info label, .profile-name-field label, .shortcut-name'),
              term
            ),
            this.markSettingsText(small, term),
          ].some(Boolean);
          const choice =
            term && !found && this.settingChoices(row).find((name) => fold(name).includes(term));
          // A choice of a list, a color or a theme is named; a button or a key is there to see
          if (choice && small && row.querySelector('option, .swatch-btn')) {
            const told = document.createElement('small');
            told.className = 'setting-option-found';
            told.textContent = i18n.t('settings.option', { name: choice });
            this.markSettingsText(told, term);
            small.after(told);
          }
          row.hidden = !!term && !found && !choice && !named && !wholeGroup;
          // (a setting this system does not have is never shown)
          if (!row.hidden && row.style.display !== 'none') inSection += 1;
        });
        section.hidden = !inSection;
        inGroup += inSection;
      });
      group.hidden = !inGroup;
      total += inGroup;
      const tab = this.settingsTabs[i];
      tab.disabled = !inGroup;
      tab.querySelector('em').textContent = term && inGroup ? inGroup : '';
    });
    const shortcuts = page.querySelector('[data-content="shortcuts"]');
    shortcuts.classList.toggle(
      'is-single',
      shortcuts.querySelectorAll('.settings-section:not([hidden])').length < 2
    );
    document.getElementById('settingsSearch').classList.toggle('is-full', !!term);
    document.getElementById('settingsSearchClear').hidden = !input.value;
    page.querySelector('.settings-search-count').textContent =
      term && total ? i18n.t(`settings.found${total === 1 ? 'One' : ''}`, { count: total }) : '';
    const none = page.querySelector('.settings-none');
    none.hidden = !!total;
    none.querySelector('p').textContent = i18n.t('settings.nothingFound', {
      term: input.value.trim(),
    });
    if (keepPlace) return;
    this.settingsJump = false;
    this.settingsScroll.scrollTop = 0;
    this.followSettingsScroll();
  }
}
