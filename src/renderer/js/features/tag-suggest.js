// Adding a tag in the editor: under the field, the tags used before that fit what is typed (the
// most used ones while it is empty), and a row that makes a new one. Enter adds what is typed, as
// before; a suggestion is taken with the arrow keys and Enter, or with a click.

import { i18n } from '../i18n.js';

const MAX_SUGGESTIONS = 6;

export class TagSuggestFeature {
  // The tags to offer: those starting with the text first, then those with it inside; not the ones
  // the note has
  suggestedTags(text) {
    const typed = this.tagKey(text);
    const own = new Set((this.tags || []).map((tag) => this.tagKey(tag)));
    const fitting = this.allTags().filter(({ key }) => !own.has(key) && key.includes(typed));
    return [
      ...fitting.filter(({ key }) => key.startsWith(typed)),
      ...fitting.filter(({ key }) => !key.startsWith(typed)),
    ].slice(0, MAX_SUGGESTIONS);
  }

  renderTagSuggestions() {
    const box = this.tagSuggestions;
    const text = this.tagInput.value.trim();
    const typed = this.tagKey(text);
    const found = this.suggestedTags(text);
    const known =
      (this.tags || []).some((tag) => this.tagKey(tag) === typed) ||
      this.allTags().some(({ key }) => key === typed);
    const row = (icon, name, tag, count) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tag-suggestion';
      button.tabIndex = -1;
      button.setAttribute('role', 'option');
      button.dataset.tag = tag;
      button.innerHTML = `<i class="fas ${icon}"></i><span></span>`;
      button.querySelector('span').textContent = name;
      if (count) {
        const small = document.createElement('small');
        small.textContent = i18n.t(`props.tagNotes${count === 1 ? 'One' : ''}`, { count });
        button.appendChild(small);
      }
      return button;
    };
    const rows = [];
    if (found.length) {
      const title = document.createElement('div');
      title.className = 'props-pop-title';
      title.textContent = i18n.t('props.yourTags');
      rows.push(title, ...found.map((tag) => row('fa-hashtag', tag.name, tag.name, tag.count)));
    }
    if (text && !known) {
      if (found.length) {
        const line = document.createElement('div');
        line.className = 'menu-divider';
        rows.push(line);
      }
      rows.push(row('fa-plus', i18n.t('props.createTag', { name: text }), text));
    }
    box.replaceChildren(...rows);
    box.classList.toggle('hidden', !rows.length);
    if (!rows.length) return;
    const field = this.tagInput.parentElement.getBoundingClientRect();
    const below = field.bottom + 6;
    const over = below + box.offsetHeight > window.innerHeight - 8;
    this.positionMenu(box, field.left, over ? field.top - 6 - box.offsetHeight : below);
  }

  hideTagSuggestions() {
    this.tagSuggestions?.classList.add('hidden');
  }

  takeTagSuggestion(row) {
    this.tagInput.value = '';
    this.addTag(row.dataset.tag);
    this.tagInput.blur();
  }

  setupTagSuggestions() {
    const box = document.createElement('div');
    box.id = 'tagSuggestions';
    box.className = 'props-popover menu hidden';
    box.setAttribute('role', 'listbox');
    document.body.appendChild(box);
    this.tagSuggestions = box;
    // The field keeps the caret while the list is used (leaving it adds what is typed)
    box.addEventListener('mousedown', (e) => e.preventDefault());
    box.addEventListener('click', (e) => {
      const row = e.target.closest('.tag-suggestion');
      if (row) this.takeTagSuggestion(row);
    });
    const input = this.tagInput;
    input.addEventListener('focus', () => this.renderTagSuggestions());
    input.addEventListener('input', () => this.renderTagSuggestions());
    input.addEventListener('blur', () => this.hideTagSuggestions());
    input.addEventListener('keydown', (e) => {
      const rows = [...box.querySelectorAll('.tag-suggestion')];
      const at = rows.findIndex((row) => row.classList.contains('active'));
      if (e.key === 'Enter' && at >= 0) {
        e.preventDefault();
        this.takeTagSuggestion(rows[at]);
        return;
      }
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!step || !rows.length) return;
      e.preventDefault();
      // Past either end nothing is marked: Enter adds what is typed again
      const next = at < 0 && step < 0 ? rows.length - 1 : at + step;
      rows.forEach((row, i) => row.classList.toggle('active', i === next));
    });
    window.addEventListener('resize', () => this.hideTagSuggestions());
    document.addEventListener('scroll', () => this.hideTagSuggestions(), {
      capture: true,
      passive: true,
    });
  }
}
