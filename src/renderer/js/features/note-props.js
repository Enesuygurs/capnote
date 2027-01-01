// The note's properties in a row of chips under the title: mood, weather, tags and reminders.
// An empty one is a faint "+ Mood" chip; a click opens its small window under the chip (tags are
// typed in place). The reminder window shows the time chosen, quick choices, the date and time
// rows and how often it repeats.

import { i18n } from '../i18n.js';

const pad = (n) => String(n).padStart(2, '0');

export class NotePropsFeature {
  // ============ Chips ============

  updatePropChips() {
    if (!this.noteProps) return;
    this.renderToneChip(this.moodChip, this.findMoodButton(this.selectedMood), 'props.mood');
    this.renderToneChip(
      this.weatherChip,
      this.findWeatherButton(this.selectedWeather),
      'props.weather'
    );
    this.renderReminderChip();
    // At most three tags: the add chip goes once there are three
    this.addTagChip?.classList.toggle('hidden', (this.tags || []).length >= 3);
  }

  // A mood or weather chip: its icon in its color and its name, or "+ Mood"
  renderToneChip(chip, button, emptyKey) {
    if (!chip) return;
    chip.innerHTML = '';
    chip.classList.toggle('is-empty', !button);
    delete chip.dataset.tone;
    if (!button) {
      chip.innerHTML = `<i class="fas fa-plus"></i><span>${i18n.t(emptyKey)}</span>`;
      return;
    }
    chip.dataset.tone = button.dataset.mood || button.dataset.weather;
    const icon = button.querySelector('i').cloneNode();
    icon.classList.add('prop-tone-icon');
    const label = document.createElement('span');
    label.textContent = i18n.t(button.dataset.i18nTitle);
    chip.append(icon, label);
  }

  // The note's coming reminders, the nearest first
  upcomingNoteReminders(note = this.currentNote) {
    if (!note) return [];
    const now = new Date();
    return (this.reminders || [])
      .filter((r) => r.noteId === note.id && !r.dismissed && new Date(r.datetime) > now)
      .sort((a, b) => new Date(a.datetime) - new Date(b.datetime));
  }

  // "Today", "Tomorrow" or "Thu 5 Mar"
  relativeDayLabel(date) {
    const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diff = Math.round((day(date) - day(this.dashboardNow())) / 86400000);
    if (diff === 0) return i18n.t('reminder.today');
    if (diff === 1) return i18n.t('reminder.tomorrow');
    return date.toLocaleDateString(this.getLocale(), {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }

  renderReminderChip() {
    const chip = this.reminderChip;
    if (!chip) return;
    const [next, ...more] = this.upcomingNoteReminders();
    chip.classList.toggle('is-empty', !next);
    chip.classList.toggle('is-set', !!next);
    if (!next) {
      chip.innerHTML = `<i class="fas fa-plus"></i><span>${i18n.t('props.reminder')}</span>`;
      return;
    }
    const date = new Date(next.datetime);
    const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
    const repeat =
      next.recurrence && next.recurrence !== 'none'
        ? ` <span class="prop-chip-sub">· ${this._recurrenceLabel(next.recurrence)}</span>`
        : '';
    const extra = more.length ? ` <span class="prop-chip-sub">+${more.length}</span>` : '';
    chip.innerHTML = `<i class="fas fa-bell"></i><span>${this.escapeHtml(
      `${this.relativeDayLabel(date)} ${time}`
    )}</span>${repeat}${extra}`;
  }

  // ============ The windows ============

  propsPopover(name) {
    return document.querySelector(`.props-popover[data-pop="${name}"]`);
  }

  // Open a chip's window under it (above it when there is no room); a second click closes it
  togglePropsPopover(name) {
    const open = this.openPropsName;
    this.closePropsPopover();
    if (open === name) return;
    const popover = this.propsPopover(name);
    const chip = this.noteProps?.querySelector(`.prop-chip[data-pop="${name}"]`);
    if (!popover || !chip) return;
    if (name === 'reminder') this.renderReminderSummary();
    popover.classList.remove('hidden');
    const rect = chip.getBoundingClientRect();
    const { width, height } = popover.getBoundingClientRect();
    const margin = 8;
    const below = rect.bottom + 6;
    const top =
      below + height <= window.innerHeight - margin
        ? below
        : Math.max(margin, rect.top - 6 - height);
    popover.style.left = `${Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin))}px`;
    popover.style.top = `${top}px`;
    chip.classList.add('is-open');
    this.openPropsName = name;
  }

  closePropsPopover() {
    if (!this.openPropsName) return;
    this.propsPopover(this.openPropsName)?.classList.add('hidden');
    this.noteProps
      ?.querySelectorAll('.prop-chip.is-open')
      .forEach((chip) => chip.classList.remove('is-open'));
    this.openPropsName = null;
    this.hideReminderPickers?.();
  }

  // ============ The reminder window ============

  // The time chosen in large type ("Tomorrow · 09:00") and how often it repeats
  renderReminderSummary() {
    const box = document.getElementById('reminderSummary');
    if (!box) return;
    const value = this.reminderDatetime?.value;
    const main = box.querySelector('.rem-summary-main');
    const sub = box.querySelector('.rem-summary-sub');
    box.classList.toggle('is-set', !!value);
    if (!value) {
      main.textContent = i18n.t('reminder.pickWhen');
      sub.textContent = i18n.t('reminder.pickWhenHint');
      return;
    }
    const date = new Date(value);
    main.innerHTML = `${this.escapeHtml(this.relativeDayLabel(date))} <span class="rem-dot">·</span> ${pad(
      date.getHours()
    )}:${pad(date.getMinutes())}`;
    const repeat = this.reminderRecurrence?.value || 'none';
    sub.innerHTML = `<i class="fas fa-rotate"></i> ${this.escapeHtml(
      i18n.t(`reminder.every_${repeat}`)
    )}`;
    // The quick choice that matches the time chosen is marked
    this.reminderPopover?.querySelectorAll('.rem-quick-btn').forEach((btn) => {
      const quick = this.quickReminderDate(btn.dataset.quick);
      btn.classList.toggle('active', !!quick && quick.getTime() === date.getTime());
    });
  }

  // This evening at 20:00 (tomorrow's when that has passed), tomorrow at 09:00, next Monday at 09:00
  quickReminderDate(kind) {
    const now = this.dashboardNow();
    const at = (days, hour) =>
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, 0, 0, 0);
    if (kind === 'evening') {
      const today = at(0, 20);
      return today > now ? today : at(1, 20);
    }
    if (kind === 'tomorrow') return at(1, 9);
    if (kind === 'nextWeek') return at((8 - now.getDay()) % 7 || 7, 9);
    return null;
  }

  setupNoteProps() {
    this.noteProps = document.getElementById('noteProps');
    if (!this.noteProps) return;
    this.moodChip = document.getElementById('moodChip');
    this.weatherChip = document.getElementById('weatherChip');
    this.reminderChip = document.getElementById('reminderChip');
    this.addTagChip = document.getElementById('addTagChip');
    this.reminderPopover = document.getElementById('reminderPopover');

    this.noteProps.querySelectorAll('.prop-chip[data-pop]').forEach((chip) => {
      chip.addEventListener('click', () => this.togglePropsPopover(chip.dataset.pop));
    });

    // Choosing a mood or a weather closes its window
    document
      .querySelectorAll('#moodPopover .mood-btn, #weatherPopover .weather-btn')
      .forEach((btn) =>
        btn.addEventListener('click', () => {
          this.updatePropChips();
          this.closePropsPopover();
        })
      );

    // Tags are typed in place: the add chip becomes a field, with the tags used before under it
    this.setupTagSuggestions();
    const showTagInput = (show) => {
      this.tagInput.parentElement.classList.toggle('hidden', !show);
      this.addTagChip.classList.toggle('hidden', show || (this.tags || []).length >= 3);
    };
    this.addTagChip.addEventListener('click', () => {
      this.closePropsPopover();
      showTagInput(true);
      this.tagInput.focus();
    });
    this.tagInput.addEventListener('blur', () => {
      const text = this.tagInput.value.trim();
      if (text) this.addTag(text);
      this.tagInput.value = '';
      showTagInput(false);
    });
    this.tagInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.tagInput.value = '';
        this.tagInput.blur();
      } else if (e.key === 'Enter' && (this.tags || []).length >= 2) {
        // The third tag is the last: the field closes after it
        setTimeout(() => this.tagInput.blur(), 0);
      }
    });

    // The reminder window
    this.reminderPopover
      ?.querySelector('.rem-close')
      ?.addEventListener('click', () => this.closePropsPopover());
    this.reminderPopover?.querySelectorAll('.rem-quick-btn').forEach((btn) =>
      btn.addEventListener('click', () => {
        this.hideReminderPickers?.();
        this.setReminderMoment(this.quickReminderDate(btn.dataset.quick));
      })
    );
    this.reminderRecurrence?.addEventListener('change', () => this.renderReminderSummary());

    // A press outside the windows, their chips and the date and time pickers closes them; so does Esc
    document.addEventListener(
      'mousedown',
      (e) => {
        if (!this.openPropsName) return;
        if (
          e.target.closest?.(
            '.props-popover, .prop-chip[data-pop], #reminderPicker, #reminderTimePicker'
          )
        )
          return;
        this.closePropsPopover();
      },
      true
    );
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape' || !this.openPropsName) return;
        e.preventDefault();
        e.stopPropagation();
        this.closePropsPopover();
      },
      true
    );
    window.addEventListener('resize', () => this.closePropsPopover());
    this.updatePropChips();
  }
}
