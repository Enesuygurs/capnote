// Locked notes are stored encrypted, reject a wrong password, lock again when left and stay out of search and backups

export async function run() {
  const a = window.app;
  const answer = (pw) =>
    setTimeout(() => {
      if (!a.lockModal.classList.contains('hidden')) {
        a.lockPassword.value = pw ?? '';
        a.lockPasswordAgain.value = pw ?? '';
        a.confirmNewPassword();
        return;
      }
      a.passwordInput.value = pw ?? '';
      pw === null ? a.hidePasswordModal() : a.handlePasswordConfirm();
    }, 30);
  const stored = async () =>
    (await window.electronAPI.storage.load()).data.notes.find((n) => n.title === 'Secret');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const r = {};

  a.createNewNote();
  a.noteTitle.value = 'Secret';
  a.richEditor.innerHTML = '<p>top secret</p>';
  a.saveNote(true);
  const n = a.currentNote;
  // The window that sets the password: twice the same, and a hint without it
  const locking = a.toggleLock(n.id);
  a.lockPassword.value = 'pw1';
  a.lockPasswordAgain.value = 'pw';
  const differs = a.canLock();
  a.lockPasswordAgain.value = 'pw1';
  a.lockHint.value = 'it is PW1';
  const givesItAway = a.canLock();
  a.lockHint.value = 'first letters';
  r.window = { differs, givesItAway, right: a.canLock() };
  a.confirmNewPassword();
  await locking;
  r.afterLock = {
    hint: n.lockHint,
    leaksPlain: JSON.stringify((await window.electronAPI.storage.load()).data.notes).includes(
      'top secret'
    ),
    hasPassword: 'password' in (await stored()),
    hasCipher: !!(await stored()).encrypted,
    memoryContent: n.content,
  };

  // The password is asked on the note's page, not in a dialog
  await a.unlockNoteForViewing(n);
  r.pageAsks =
    !!a.viewerText.querySelector('.locked-note-form') &&
    a.passwordModal.classList.contains('hidden');
  await a.unlockWithPassword(n, 'nope');
  r.wrongPwRejected = a.isNoteLockedForView(n);
  // On the page a wrong one is struck out and the hint shows
  const form = a.viewerText.querySelector('.locked-note-form');
  form.querySelector('.locked-note-input').value = 'nope';
  form.requestSubmit();
  for (let i = 0; i < 100 && !form.classList.contains('is-wrong'); i++) await wait(50);
  r.wrongPage = {
    struck: !!form.querySelector('.pw-strike'),
    hint: form.querySelector('.pw-hint').textContent,
  };

  await a.unlockWithPassword(n, 'pw1');
  r.unlockedView = a.viewerText.textContent.includes('top secret');

  await a.editCurrentNote();
  a.richEditor.innerHTML = '<p>edited secret</p>';
  a.saveNote(true);
  await wait(1500);
  r.afterEdit = {
    leaksPlain: JSON.stringify((await window.electronAPI.storage.load()).data.notes).includes(
      'edited secret'
    ),
    decrypts: await (
      await import(new URL('js/note-crypto.js', location.href).href)
    ).decrypt((await stored()).encrypted, 'pw1'),
  };

  // leave the note -> auto-lock wipes plaintext
  a.createNewNote();
  a.cancelEdit();
  a.createNewNote();
  a.noteTitle.value = 'Other';
  a.richEditor.innerHTML = '<p>o</p>';
  a.saveNote(true);
  a.selectNote(a.notes.find((x) => x.title === 'Other'));
  r.autoLocked = { locked: a.isNoteLockedForView(n), memoryContent: n.content };

  // search must not reveal locked content
  a.searchInput.value = 'edited';
  a.searchNotes();
  r.searchHits = a.notesList.querySelectorAll('.note-item').length;
  a.searchInput.value = '';
  a.searchNotes();

  const backup = a.serializeNotes().find((x) => x.title === 'Secret');
  r.backupLeaks = JSON.stringify(backup).includes('edited secret');

  answer('pw1');
  await a.toggleLock(n.id);
  r.permanentUnlock = {
    locked: n.isLocked,
    hintGone: !('lockHint' in n),
    content: n.content,
    cipherGone: !('encrypted' in (await stored())),
    storedContent: (await stored()).content,
  };
  return r;
}

export const expected = {
  window: { differs: false, givesItAway: false, right: true },
  afterLock: {
    hint: 'first letters',
    leaksPlain: false,
    hasPassword: false,
    hasCipher: true,
    memoryContent: '',
  },
  pageAsks: true,
  wrongPwRejected: true,
  wrongPage: { struck: true, hint: 'first letters' },
  unlockedView: true,
  afterEdit: {
    leaksPlain: false,
    decrypts: '<p>edited secret</p>',
  },
  autoLocked: {
    locked: true,
    memoryContent: '',
  },
  searchHits: 0,
  backupLeaks: false,
  permanentUnlock: {
    locked: false,
    hintGone: true,
    content: '<p>edited secret</p>',
    cipherGone: true,
    storedContent: '<p>edited secret</p>',
  },
};
