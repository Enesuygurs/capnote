// Line breaks, Tab and joined lines in the rich editor, and the reminder sound setting.
// Shift+Enter in a list saved its lines as bare newline characters, which only the editor showed:
// the reading view ran them together. Lines saved that way show as lines again, Tab keeps the
// caret in the note (it indents, or nests a list item), joining two lines leaves no hidden styles,
// and a reminder plays the sound picked in the settings.

export async function run() {
  const a = window.app;
  const ed = a.richEditor;
  const r = {};
  const caret = (node, offset) => {
    const range = document.createRange();
    range.setStart(node, offset);
    range.collapse(true);
    const s = window.getSelection();
    s.removeAllRanges();
    s.addRange(range);
  };
  const key = (k, shiftKey = false) => {
    const e = new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true });
    ed.dispatchEvent(e);
    return e.defaultPrevented;
  };
  const load = (html) => {
    ed.innerHTML = html;
    a.resetEditorHistory();
    ed.focus();
  };

  // The editor does not keep newlines as text, so the browser writes line breaks as <br>
  r.editorWhiteSpace = getComputedStyle(ed).whiteSpace;

  // A note saved with newlines shows them as lines in the reading view and in the editor
  const old = '<ul><li>a</li><li>b\n\n\nyazı</li></ul><pre><code>x\ny</code></pre>\n<p>son</p>';
  r.repaired = a.noteHtml(old);
  a.createNewNote();
  a.noteTitle.value = 'Satırlar';
  a.finishEditing();
  a.currentNote.content = old;
  a.displayNote(a.currentNote);
  r.viewerBreaks = a.viewerText.querySelectorAll('li br').length;
  await a.editCurrentNote();
  r.editorBreaks = ed.querySelectorAll('li br').length;
  r.codeKeepsNewline = ed.querySelector('pre').textContent.includes('\n');

  // Tab nests a list item under the one above it, Shift+Tab takes it out; the caret stays in it
  load('<ul><li>abc</li><li>def</li></ul>');
  caret(ed.querySelectorAll('li')[1].firstChild, 0);
  r.tabHandled = key('Tab');
  r.nested = ed.innerHTML;
  r.caretInNested = window.getSelection().anchorNode.textContent;
  key('Tab', true);
  r.outdented = ed.innerHTML;
  // Shift+Tab on an item of the note's own list makes it a line
  load('<ul><li>abc</li><li>def</li><li>ghi</li></ul>');
  caret(ed.querySelectorAll('li')[1].firstChild, 0);
  key('Tab', true);
  r.toLine = ed.innerHTML;
  // In a line Tab indents and the focus stays in the note
  load('<p>abc</p>');
  caret(ed.firstChild.firstChild, 0);
  r.lineTabHandled = key('Tab');
  // Four spaces (the browser writes them as spaces and non-breaking spaces in turn)
  r.lineIndented = /^[\u00a0 ]{4}abc$/.test(ed.textContent);
  r.focusKept = document.activeElement === ed;

  // A joined line's inline styles that only repeat its line's own are dropped
  load('<p>abc<span style="caret-color: auto;">def</span></p>');
  caret(ed.querySelector('span').firstChild, 0);
  ed.dispatchEvent(new InputEvent('input', { inputType: 'deleteContentBackward', bubbles: true }));
  r.joined = ed.innerHTML;
  // A colour picked for the text stays
  load('<p>abc<span style="color: rgb(255, 0, 0);">def</span></p>');
  caret(ed.querySelector('span').firstChild, 0);
  ed.dispatchEvent(new InputEvent('input', { inputType: 'deleteContentBackward', bubbles: true }));
  r.colourKept = !!ed.querySelector('span[style*="color"]');
  a.cancelEdit();

  // The reminder sound: Capnote's own by default, chosen in the settings
  const select = document.getElementById('reminderSoundSelect');
  r.soundDefault = a.reminderSound();
  r.soundOptions = [...select.options].map((o) => o.value);
  select.value = 'bell';
  select.dispatchEvent(new Event('change'));
  r.soundSaved = a.settings.reminderSound;
  // Capnote's own sound keeps the system notification silent; the system sound does not
  r.silentWithOwn = a.playReminderAlert();
  a.setSetting('reminderSound', 'system');
  r.silentWithSystem = a.playReminderAlert();
  a.setSetting('reminderSound', 'capnote');
  return r;
}

export const expected = {
  editorWhiteSpace: 'normal',
  repaired: '<ul><li>a</li><li>b<br><br><br>yazı</li></ul><pre><code>x\ny</code></pre>\n<p>son</p>',
  viewerBreaks: 3,
  editorBreaks: 3,
  codeKeepsNewline: true,
  tabHandled: true,
  nested: '<ul><li>abc<ul><li>def</li></ul></li></ul>',
  caretInNested: 'def',
  outdented: '<ul><li>abc</li><li>def</li></ul>',
  toLine: '<ul><li>abc</li></ul><p>def</p><ul><li>ghi</li></ul>',
  lineTabHandled: true,
  lineIndented: true,
  focusKept: true,
  joined: '<p>abcdef</p>',
  colourKept: true,
  soundDefault: 'capnote',
  soundOptions: ['capnote', 'bell', 'soft', 'drop', 'digital', 'system', 'none'],
  soundSaved: 'bell',
  silentWithOwn: true,
  silentWithSystem: false,
};
