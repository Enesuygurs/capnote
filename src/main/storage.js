/**
 * App data storage: one JSON file per collection inside userData/data.
 * Writes are atomic (temp file + rename), the previous version is kept as .bak,
 * and a copy of all files is taken once per day (the last 7 days are kept). A locked note is
 * kept encrypted in those copies too.
 * A daily copy can be restored; the data from before the restore is kept in
 * backups/before-restore, so a restore can be undone the same way.
 */

import fs from 'fs';
import path from 'path';

const COLLECTIONS = [
  'notes',
  'folders',
  'reminders',
  'notifications',
  'todos',
  // Tasks of the tasks page that belong to no note
  'tasks',
  // Routines and the turns ticked off
  'routines',
  'templates',
  'settings',
  // Deleted notes, kept for 14 days
  'trash',
];
const DAILY_BACKUPS_TO_KEEP = 7;
// What a restore brings back: the user's data, not their settings
const RESTORED = COLLECTIONS.filter((key) => key !== 'settings');
const BEFORE_RESTORE = 'before-restore';
// YYYY-MM-DD of the local day
const localDay = (date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
const isBackupId = (id) => /^\d{4}-\d{2}-\d{2}$/.test(id) || id === BEFORE_RESTORE;

class JsonStore {
  constructor(baseDir) {
    this.dataDir = path.join(baseDir, 'data');
    this.backupDir = path.join(baseDir, 'backups');
    fs.mkdirSync(this.dataDir, { recursive: true });
  }

  fileFor(key) {
    if (!COLLECTIONS.includes(key)) throw new Error(`Unknown collection: ${key}`);
    return path.join(this.dataDir, `${key}.json`);
  }

  // Whether any collection has ever been written (false on first launch)
  isInitialized() {
    return COLLECTIONS.some((key) => fs.existsSync(this.fileFor(key)));
  }

  readFile(file) {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }

  read(key) {
    const file = this.fileFor(key);
    if (!fs.existsSync(file)) return undefined;
    try {
      return this.readFile(file);
    } catch (err) {
      // A damaged file falls back to the previous version
      console.error(`Could not read ${key}.json, trying the backup:`, err);
      try {
        return this.readFile(`${file}.bak`);
      } catch {
        return undefined;
      }
    }
  }

  readAll() {
    const data = {};
    COLLECTIONS.forEach((key) => {
      data[key] = this.read(key);
    });
    return data;
  }

  write(key, value) {
    const file = this.fileFor(key);
    // Snapshot the state before the first change of the day
    this.backupDaily();
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(value), 'utf8');
    if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.bak`);
    fs.renameSync(tmp, file);
    if (key === 'notes') this.sealOlderCopies(value);
  }

  // A locked note must not stay readable in an older copy (the daily backups, the .bak of the
  // last write, the trash and its copies): there such a note is put in as it is stored now,
  // encrypted. Runs when the locked notes change, not on every save.
  sealOlderCopies(notes) {
    const locked = new Map(
      (Array.isArray(notes) ? notes : []).filter((n) => n && n.isLocked).map((n) => [n.id, n])
    );
    const signature = [...locked.values()]
      .map((n) => `${n.id}:${n.encrypted?.iv || ''}:${n.sealedMeta?.iv || ''}`)
      .sort()
      .join('|');
    if (signature === this.sealedSignature) return;
    this.sealedSignature = signature;
    if (!locked.size) return;
    const readable = (copy, note) =>
      !copy.isLocked ||
      !!String(copy.content || '').trim() ||
      (copy.history || []).some((entry) => entry && entry.version) ||
      (!!note.sealedMeta && (!!copy.title || (copy.tags || []).length > 0));
    // The notes files hold the notes; the trash files hold { note, deletedAt, ... } entries, where
    // a note deleted while it was readable may still be
    const trashFile = this.fileFor('trash');
    const files = [
      [`${this.fileFor('notes')}.bak`, false],
      [trashFile, true],
      [`${trashFile}.bak`, true],
      ...this.backupIds().flatMap((id) => [
        [path.join(this.backupDir, id, 'notes.json'), false],
        [path.join(this.backupDir, id, 'trash.json'), true],
      ]),
    ];
    files.forEach(([file, isTrash]) => {
      try {
        if (!fs.existsSync(file)) return;
        const copies = this.readFile(file);
        if (!Array.isArray(copies)) return;
        let changed = false;
        const sealed = copies.map((item) => {
          const copy = isTrash ? item?.note : item;
          const note = copy && locked.get(copy.id);
          if (!note || !readable(copy, note)) return item;
          changed = true;
          return isTrash ? { ...item, note } : note;
        });
        if (!changed) return;
        const tmp = `${file}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(sealed), 'utf8');
        fs.renameSync(tmp, file);
      } catch (err) {
        console.warn('Sealing an older copy failed:', file, err);
      }
    });
  }

  // Copy all collections into backups/YYYY-MM-DD once a day and prune old days. The day is the
  // local one, as the list in the settings shows it (older folders named by the UTC day still read).
  backupDaily(now = new Date()) {
    const today = localDay(now);
    const target = path.join(this.backupDir, today);
    if (fs.existsSync(target)) return;
    try {
      fs.mkdirSync(target, { recursive: true });
      COLLECTIONS.forEach((key) => {
        const file = this.fileFor(key);
        if (fs.existsSync(file)) fs.copyFileSync(file, path.join(target, `${key}.json`));
      });
      const days = fs
        .readdirSync(this.backupDir)
        .filter((name) => /^\d{4}-\d{2}-\d{2}$/.test(name))
        .sort();
      days.slice(0, Math.max(0, days.length - DAILY_BACKUPS_TO_KEEP)).forEach((name) => {
        fs.rmSync(path.join(this.backupDir, name), { recursive: true, force: true });
      });
    } catch (err) {
      console.warn('Daily backup failed:', err);
    }
  }

  backupIds() {
    if (!fs.existsSync(this.backupDir)) return [];
    return fs
      .readdirSync(this.backupDir)
      .filter((id) => isBackupId(id) && fs.statSync(path.join(this.backupDir, id)).isDirectory());
  }

  readBackup(id, key) {
    const file = path.join(this.backupDir, id, `${key}.json`);
    if (!fs.existsSync(file)) return undefined;
    try {
      return this.readFile(file);
    } catch {
      return undefined;
    }
  }

  // The backups, the copy from before the last restore first, then the days from the newest
  listBackups() {
    const count = (value) => (Array.isArray(value) ? value.length : 0);
    return this.backupIds()
      .map((id) => {
        const takenAt = path.join(this.backupDir, id, 'taken-at.txt');
        return {
          id,
          takenAt: fs.existsSync(takenAt) ? fs.readFileSync(takenAt, 'utf8').trim() : null,
          notes: count(this.readBackup(id, 'notes')),
          folders: count(this.readBackup(id, 'folders')),
        };
      })
      .sort((a, b) =>
        a.id === BEFORE_RESTORE ? -1 : b.id === BEFORE_RESTORE ? 1 : b.id.localeCompare(a.id)
      );
  }

  // Put a backup's data back (the settings stay as they are). The current data is copied to
  // before-restore first; restoring before-restore itself swaps the two.
  restoreBackup(id) {
    if (!isBackupId(id) || !this.backupIds().includes(id)) throw new Error('Unknown backup');
    const restored = {};
    RESTORED.forEach((key) => {
      restored[key] = this.readBackup(id, key);
    });

    const keep = path.join(this.backupDir, BEFORE_RESTORE);
    fs.rmSync(keep, { recursive: true, force: true });
    fs.mkdirSync(keep, { recursive: true });
    COLLECTIONS.forEach((key) => {
      const file = this.fileFor(key);
      if (fs.existsSync(file)) fs.copyFileSync(file, path.join(keep, `${key}.json`));
    });
    fs.writeFileSync(path.join(keep, 'taken-at.txt'), new Date().toISOString(), 'utf8');

    RESTORED.forEach((key) => {
      if (restored[key] !== undefined) {
        this.write(key, restored[key]);
      } else {
        // Not written yet on that day: it starts empty, as it was
        const file = this.fileFor(key);
        fs.rmSync(file, { force: true });
        fs.rmSync(`${file}.bak`, { force: true });
      }
    });
  }

  // Files attached to notes in any backup, so cleaning up unused uploads keeps what a restore
  // would need. null when a locked note in a backup has no list of its files (nothing is known).
  backupAttachments() {
    const names = new Set();
    for (const id of this.backupIds()) {
      const notes = this.readBackup(id, 'notes');
      if (!Array.isArray(notes)) continue;
      for (const note of notes) {
        if (note && note.isLocked && !Array.isArray(note.attachments)) return null;
        (note?.attachments || []).forEach((name) => names.add(name));
        // Files attached to the note (its "Ekler")
        (note?.attachedFiles || []).forEach((file) => file?.name && names.add(file.name));
      }
    }
    return [...names];
  }
}

export { JsonStore, COLLECTIONS };
