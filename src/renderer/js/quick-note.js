// The quick note window: a title, a text written in the app's own note editor (quick-editor.js),
// and a sentence that says where the note goes and when it is reminded of; its colored words are
// the choices. Saved with Ctrl+Enter or the round button (a paper plane flies to the folder, then
// the main window adds the note) or opened in the app to go on writing there; Escape closes it.
// The language, theme, accent and "format while typing" come from the app settings in the address,
// and follow them when they change while the window is open.

import { i18n } from './i18n.js';
import { createQuickEditor } from './quick-editor.js';

const params = new URLSearchParams(location.search);
const api = window.quickNote;
const title = document.getElementById('qnTitle');
const save = document.getElementById('qnSave');
const error = document.getElementById('qnError');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const editor = createQuickEditor({
  box: document.getElementById('qnText'),
  tools: document.getElementById('qnTools'),
  slashMenu: document.getElementById('slashMenu'),
  onChange: () => update(),
});

let language = 'tr';
const showLanguage = () => {
  i18n.setLanguage(language);
  const mod = api?.platform === 'darwin' ? '⌘' : 'Ctrl';
  save.title = i18n.t('quickNote.saveKeys', { mod });
  save.setAttribute('aria-label', save.title);
  editor.showLanguage();
  showDate();
  drawSentence();
};
let languageReady = false;

// { lang, theme, accent, autoFormat }, as the address gives them and as they change later
function applySettings(settings) {
  const root = document.documentElement;
  root.dataset.theme = settings.theme === 'dark' ? 'dark' : 'light';
  const accent = /^#[0-9a-f]{6}$/i.test(settings.accent || '') ? settings.accent : '';
  ['--accent-color', '--primary-color'].forEach((name) =>
    accent ? root.style.setProperty(name, accent) : root.style.removeProperty(name)
  );
  editor.setAutoFormat(settings.autoFormat !== '0');
  const lang = settings.lang === 'en' ? 'en' : 'tr';
  if (lang !== language) {
    language = lang;
    if (languageReady) showLanguage();
  }
}
applySettings(Object.fromEntries(params));
api?.onSettings?.(applySettings);

const note = () => ({
  title: title.value.replace(/\s+/g, ' ').trim(),
  html: editor.html(),
  folderId: folderNow()?.id ?? null,
  remindAt: chosen.day === null ? null : momentOf(chosen.day, chosen.time).toISOString(),
});
const isEmpty = () => !title.value.trim() && editor.isEmpty();
const update = () => {
  save.disabled = isEmpty();
  document.body.classList.toggle('is-empty', isEmpty());
  error.textContent = '';
  measureTitle();
};

// The pen line under the title is as long as its last row
const titleCopy = document.getElementById('qnTitleCopy');
const titleLine = document.getElementById('qnTitleLine');
function measureTitle() {
  titleCopy.textContent = title.value || title.placeholder;
  const range = document.createRange();
  range.selectNodeContents(titleCopy);
  const rows = [...range.getClientRects()].filter((r) => r.width > 1);
  const last = rows[rows.length - 1];
  if (!last) return;
  const right = Math.max(...rows.filter((r) => Math.abs(r.top - last.top) < 4).map((r) => r.right));
  const width = right - titleCopy.getBoundingClientRect().left;
  titleLine.style.width = `${Math.min(width, title.clientWidth)}px`;
}

// ============ The date at the top ============
const locale = () => (language === 'en' ? 'en-US' : 'tr-TR');
function showDate() {
  const now = new Date();
  const part = (options) => now.toLocaleDateString(locale(), options);
  const day =
    language === 'en'
      ? part({ weekday: 'long', month: 'long', day: 'numeric' })
      : `${part({ day: 'numeric', month: 'long' })} ${part({ weekday: 'long' })}`;
  const time = now.toLocaleTimeString(locale(), {
    hour: language === 'en' ? 'numeric' : '2-digit',
    minute: '2-digit',
  });
  document.getElementById('qnDate').textContent = `${day}, ${time}`;
}

// ============ The sentence ============
// "This note goes to Work, reminder tomorrow at 10:00.": a click on a colored word shows the other
// choices in its place. folder: an id (null: the notes list); day: its midnight (null: no reminder)
const sentence = document.getElementById('qnSentence');
const TIMES = ['09:00', '10:00', '13:00', '17:00', '19:00', '21:00'];
const LINES = [
  'M1 3.6C28 1.6 66 1.4 99 3',
  'M1 2.6C34 4.2 62 1.6 99 2.4',
  'M1 3.2C24 1.4 70 3.6 99 1.8',
];
let folders = [];
const chosen = { folder: null, day: null, time: '10:00' };
let open = null;
let sent = false;

const midnight = (offset) => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset).getTime();
};
const momentOf = (day, time) => {
  const [hour, minute] = time.split(':').map(Number);
  const at = new Date(day);
  at.setHours(hour, minute, 0, 0);
  return at;
};
const dayName = (day) => {
  if (day === null) return i18n.t('quickNote.never');
  if (day === midnight(0)) return i18n.t('quickNote.today');
  if (day === midnight(1)) return i18n.t('quickNote.tomorrow');
  const name = new Date(day).toLocaleDateString(locale(), { weekday: 'long' });
  return language === 'en' ? name : name.toLocaleLowerCase('tr');
};
// "10:00’da", "13:00’te", "14:30’da": the Turkish ending follows the last number read
const timeEnding = (time) => {
  if (language === 'en') return '';
  const [hour, minute] = time.split(':').map(Number);
  const n = minute || hour;
  const ones = ['da', 'de', 'de', 'te', 'te', 'te', 'da', 'de', 'de', 'da'];
  const tens = { 10: 'da', 20: 'de', 30: 'da', 40: 'ta', 50: 'de' };
  return `’${n && n % 10 === 0 ? tens[n] : ones[n % 10]}`;
};
const folderNow = () => folders.find((f) => f.id === chosen.folder) || null;
const toneOf = (folder) => folder?.color || 'var(--accent-color)';

// The sentence's words: { key, text } plain ones, { key, kind, value, text, tone, now } choices
function sentenceWords() {
  const words = [];
  const choice = (kind, value, label, tone, now, more) =>
    words.push({ key: `${kind}:${value}`, kind, value, text: label, tone, now, ...more });
  const slots = {
    folder(end) {
      const all = open === 'folder' ? [null, ...folders] : [folderNow()];
      all.forEach((f) =>
        choice(
          'folder',
          f?.id ?? null,
          f?.name || i18n.t('nav.notes'),
          f ? toneOf(f) : 'var(--accent-text)',
          (f?.id ?? null) === (folderNow()?.id ?? null),
          { end: open === 'folder' ? '' : end }
        )
      );
    },
    day(end) {
      const week = [0, 1, 2, 3, 4, 5, 6].map(midnight);
      const all = open === 'day' ? [...week, null] : [chosen.day];
      all.forEach((day) =>
        choice(
          'day',
          day,
          dayName(day),
          day === null ? '' : 'var(--accent-text)',
          day === chosen.day,
          {
            end: open === 'day' ? '' : end,
          }
        )
      );
    },
    time(end) {
      if (open !== 'time') {
        choice('time', chosen.time, chosen.time, 'var(--accent-text)', true, {
          end: timeEnding(chosen.time) + end,
        });
        return;
      }
      [...new Set([...TIMES, chosen.time])]
        .sort()
        .filter((time) => time === chosen.time || momentOf(chosen.day, time) > new Date())
        .forEach((time) =>
          choice('time', time, time, 'var(--accent-text)', time === chosen.time, {
            field: time === chosen.time,
          })
        );
    },
  };
  const say = (key) =>
    i18n
      .t(key)
      .split(' ')
      .forEach((word, i) => {
        const slot = word.match(/^\{(\w+)\}(.*)$/);
        if (slot) slots[slot[1]](slot[2]);
        else words.push({ key: `${key.replace('Sent', '')}${i}`, text: word });
      });
  say(`quickNote.${folderNow() ? 'toFolder' : 'toList'}${sent ? 'Sent' : ''}`);
  // The reminder has a sentence of its own once it is asked for
  if (chosen.day === null && open !== 'day') {
    const last = words[words.length - 1];
    const end = last.kind ? 'end' : 'text';
    last[end] = last[end].replace(/,$/, '.');
    if (!sent) words.push({ key: 'add', add: true });
    return words;
  }
  words.push({ rowEnd: true });
  if (chosen.day === null) slots.day('');
  else say('quickNote.withReminder');
  return words;
}

// focus: the kind of choice that gets the keyboard once drawn
function drawSentence(focus) {
  const before = new Map();
  sentence
    .querySelectorAll('[data-key]')
    .forEach((el) => before.set(el.dataset.key, el.getBoundingClientRect()));
  sentence.classList.toggle('is-open', !!open);
  document.body.classList.toggle('is-choosing', !!open);
  sentence.replaceChildren(
    ...sentenceWords().map((word, i) => {
      const el = document.createElement('span');
      if (word.rowEnd) {
        el.className = 'qn-row-end';
        return el;
      }
      el.dataset.key = word.key;
      if (word.add) {
        const add = document.createElement('button');
        add.className = 'qn-add';
        add.title = i18n.t('quickNote.addReminder');
        add.setAttribute('aria-label', add.title);
        add.innerHTML = '<i class="fas fa-plus"></i>';
        add.addEventListener('click', () => {
          open = 'day';
          drawSentence('day');
        });
        if (open) el.className = 'qn-plain';
        el.append(add);
        return el;
      }
      if (!word.kind) {
        el.className = 'qn-plain';
        el.textContent = word.text;
        return el;
      }
      if (open && open !== word.kind) el.className = 'qn-plain';
      const btn = document.createElement(word.field ? 'label' : 'button');
      btn.className = 'qn-word';
      btn.dataset.kind = word.kind;
      btn.classList.toggle('is-now', word.now);
      if (word.tone) btn.style.setProperty('--word', word.tone);
      if (word.field) btn.append(timeField(word.text));
      else {
        const label = document.createElement('b');
        label.textContent = word.text;
        btn.append(label);
        if (open === word.kind) btn.setAttribute('aria-pressed', String(word.now));
        else btn.setAttribute('aria-expanded', 'false');
        btn.addEventListener('click', () => {
          if (open === word.kind) return choose(word.kind, word.value);
          open = word.kind;
          drawSentence(open);
        });
      }
      if (word.now)
        btn.insertAdjacentHTML(
          'beforeend',
          `<svg viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><path d="${LINES[i % 3]}"/></svg>`
        );
      el.append(btn, word.end || '');
      return el;
    })
  );
  sentence.classList.remove('is-long');
  sentence.classList.toggle('is-long', sentence.scrollHeight > sentence.clientHeight + 4);
  document.body.style.setProperty('--tone', toneOf(folderNow()));
  drawRoute();
  if (before.size && !calm.matches) moveWords(before);
  if (focus) {
    const field = sentence.querySelector('input');
    if (field) {
      field.focus();
      field.select();
    } else
      (
        sentence.querySelector(`[data-kind="${focus}"].is-now`) || sentence.querySelector('.qn-add')
      )?.focus();
  }
}

// Words that stay glide to their new places, new ones fade in
function moveWords(before) {
  let fresh = 0;
  sentence.querySelectorAll('[data-key]').forEach((el) => {
    const old = before.get(el.dataset.key);
    const now = el.getBoundingClientRect();
    if (!old) {
      el.animate([{ opacity: 0, transform: 'translateY(7px)' }, {}], {
        duration: 220,
        delay: 30 + 15 * Math.min(fresh++, 12),
        easing: 'ease-out',
        fill: 'backwards',
      });
      return;
    }
    const [x, y] = [old.left - now.left, old.top - now.top];
    if (x || y)
      el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], {
        duration: 260,
        easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
      });
  });
}

function choose(kind, value) {
  const folder = chosen.folder;
  chosen[kind] = value;
  // A time gone by today moves the reminder on: another hour today, or that hour tomorrow
  if (chosen.day !== null && momentOf(chosen.day, chosen.time) <= new Date()) {
    const later = TIMES.find((time) => momentOf(chosen.day, time) > new Date());
    if (kind === 'day' && later) chosen.time = later;
    else chosen.day = midnight(1);
  }
  open = null;
  drawSentence(kind);
  if (folder !== chosen.folder) traceRoute();
}

// Any other time is typed over the chosen one: "14:30", "1430" or "14"
function timeField(value) {
  const field = document.createElement('input');
  field.value = value;
  field.maxLength = 5;
  field.inputMode = 'numeric';
  field.setAttribute('aria-label', i18n.t('quickNote.time'));
  field.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    takeTime(field.value);
  });
  return field;
}

function takeTime(typed) {
  const m = typed.trim().match(/^(\d{1,2})[:. ]?(\d{2})?$/);
  if (!m || Number(m[1]) > 23 || Number(m[2] || 0) > 59) drawSentence('time');
  else choose('time', `${m[1].padStart(2, '0')}:${m[2] || '00'}`);
}

// The choices close: a time typed is taken, unless they are given up (Escape)
function closeChoices({ giveUp = false } = {}) {
  if (!open) return;
  const kind = open;
  const typed = sentence.querySelector('input')?.value;
  if (!giveUp && typed && typed !== chosen.time) takeTime(typed);
  // Not a time: the one before stays
  open = null;
  drawSentence(giveUp ? kind : null);
}

document.addEventListener('pointerdown', (e) => {
  if (open && !e.target.closest('.qn-word')) closeChoices();
});
sentence.addEventListener('keydown', (e) => {
  if (!open || !/^Arrow/.test(e.key) || e.target.tagName === 'INPUT') return;
  const all = [...sentence.querySelectorAll(`[data-kind="${open}"]`)];
  const step = /Right|Down/.test(e.key) ? 1 : -1;
  const next = all[(all.indexOf(e.target) + step + all.length) % all.length];
  e.preventDefault();
  (next.querySelector('input') || next).focus();
});

// ============ The way from the folder to the button ============
const route = document.getElementById('qnRoutePath');
const routeMask = document.querySelector('#qnRouteMask path');
const plane = document.getElementById('qnPlane');
const folderWord = () => sentence.querySelector('[data-kind="folder"].is-now');

// Where an element is at rest, also while it glides
function placeOf(el) {
  let [left, top] = [0, 0];
  for (let at = el; at; at = at.offsetParent) {
    left += at.offsetLeft;
    top += at.offsetTop;
  }
  const [width, height] = [el.offsetWidth, el.offsetHeight];
  return { left, top, width, height, bottom: top + height };
}

// From the send button, through a loop, up to the folder's name (the way the plane flies). With
// words under the name it goes round them at the window's left edge.
function drawRoute() {
  const word = folderWord();
  if (!word || open) return;
  const name = placeOf(word);
  const button = placeOf(save);
  const under = [...sentence.querySelectorAll('[data-key]')].some(
    (el) => placeOf(el).top > name.top + 20
  );
  const [x, y] = [button.left - 11, button.top + button.height / 2];
  const end = Math.min(name.left + name.width / 2, x - 150);
  const top = name.bottom + 2;
  const loop = under ? 215 : (end + x) / 2 + 24;
  // Up the edge to the name's left side, or in the gap under the words before it
  const middle = name.top + name.height / 2;
  const aside =
    name.left < 60
      ? `C11 ${middle + 16} 11 ${middle} ${name.left - 8} ${middle}`
      : `C11 ${top + 8} 24 ${top + 5} ${name.left - 26} ${top + 5}` +
        `C${name.left - 8} ${top + 5} ${name.left + 6} ${top + 6} ${name.left + 14} ${top}`;
  const path =
    `M${x} ${y}C${x - 14} ${y + 6} ${loop + 32} ${y + 3} ${loop + 8} ${y}` +
    `c-20 -2 -20 -28 -4 -28c18 0 16 27 -8 29` +
    (under
      ? `C${loop - 80} ${y + 8} 11 ${y + 14} 11 ${(top + y) / 2}` + aside
      : `C${loop - 46} ${y + 5} ${end - 6} ${y - 4} ${end} ${top}`);
  [route, routeMask].forEach((el) => el.setAttribute('d', path));
}

// Drawn again from the name on: for a folder just chosen
function traceRoute() {
  if (calm.matches) return;
  const length = route.getTotalLength() + 4;
  routeMask.animate(
    [
      { strokeDasharray: length, strokeDashoffset: -length },
      { strokeDasharray: length, strokeDashoffset: 0 },
    ],
    {
      duration: 450,
      easing: 'cubic-bezier(0.4, 0, 0.3, 1)',
    }
  );
}

// The plane leaves the button and flies along the dashes to the folder's name
function fly() {
  if (calm.matches) return Promise.resolve();
  const length = route.getTotalLength();
  const DURATION = 720;
  document.body.classList.add('is-sending');
  return new Promise((done) => {
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / DURATION));
      const at = length * (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
      const [p, a, b] = [at, at - 2, at + 2].map((d) =>
        route.getPointAtLength(Math.min(length, Math.max(0, d)))
      );
      const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      const scale = 1.15 - 0.6 * t;
      // Flying to the left it is turned over, so its fold stays below
      plane.setAttribute(
        'transform',
        `translate(${p.x} ${p.y}) rotate(${angle}) scale(${scale} ${-scale})`
      );
      if (t < 1) return requestAnimationFrame(step);
      folderWord()?.animate(
        [
          { transform: 'none' },
          { transform: 'translateY(3px) scale(0.95)' },
          { transform: 'none' },
        ],
        { duration: 220, easing: 'ease-out' }
      );
      plane.removeAttribute('transform');
      document.body.classList.add('is-sent');
      sent = true;
      drawSentence();
      setTimeout(done, 380);
    };
    requestAnimationFrame(step);
  });
}

// Save needs something written; "open in the app" also takes an empty note (the app's new note)
let busy = false;
async function send(action) {
  if (busy || (action === 'save' && isEmpty())) return;
  closeChoices();
  busy = true;
  if (action === 'save') await fly();
  const result = await api?.[action]?.(note());
  busy = false;
  if (result?.ok) return;
  sent = false;
  document.body.classList.remove('is-sending', 'is-sent');
  drawSentence();
  error.textContent = i18n.t('quickNote.failed');
}

title.addEventListener('input', update);
// Enter in the title goes on to the text
title.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' && !e.ctrlKey && !e.metaKey) || (e.key === 'Tab' && !e.shiftKey)) {
    e.preventDefault();
    editor.focus();
  }
});
// Before the editor's own Enter; in a code block Ctrl+Enter leaves the block, as in the app
document.addEventListener(
  'keydown',
  (e) => {
    if (busy || e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || editor.inCode()) return;
    e.preventDefault();
    e.stopPropagation();
    send('save');
  },
  true
);
document.addEventListener('keydown', (e) => {
  if (busy) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (editor.closeMenus()) return;
    if (open) closeChoices({ giveUp: true });
    else api?.close();
  }
});
save.addEventListener('click', () => send('save'));
document.getElementById('qnExpand').addEventListener('click', () => send('expand'));
document.getElementById('qnClose').addEventListener('click', () => api?.close());

i18n.ready.then(() => {
  languageReady = true;
  showLanguage();
  measureTitle();
});
update();
document.fonts.ready.then(measureTitle);
// The words take their places once the handwriting has loaded
document.fonts.addEventListener('loadingdone', drawRoute);
new ResizeObserver(drawRoute).observe(sentence);
setInterval(() => {
  showDate();
  // The reminder's time came while writing: it moves to tomorrow, as the sentence then says
  if (busy || open || chosen.day === null) return;
  if (momentOf(chosen.day, chosen.time) > new Date()) return;
  chosen.day = midnight(1);
  drawSentence();
}, 10000);
Promise.resolve(api?.folders?.()).then((list) => {
  folders = Array.isArray(list) ? list : [];
});

// The title first; Tab (or Enter) goes on to the text
title.focus();
