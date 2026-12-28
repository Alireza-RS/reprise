// The names of the files and folders that make up a practice record on disk.
// They stand alone here, so that the plugin can know them without waking the app.

/** The whole record, as one file of plain text. */
export const RECORD_FILE = 'reprise-record.json';
/** One copy a day of the record as it stood before that day's first save. */
export const HISTORY_DIR = 'history';
export const RECORDINGS_DIR = 'recordings';
/** Records that were put out of the way and not deleted. */
export const SET_ASIDE_DIR = 'set-aside';
/** Backup files the learner saved. */
export const BACKUPS_DIR = 'backups';
/** Says what these files are, for whoever finds them later. */
export const NOTE_FILE = 'READ ME.txt';
/** The same in an Obsidian vault, where a note is a Markdown file. */
export const VAULT_NOTE_FILE = 'READ ME.md';

/** The sub-folders the app makes for itself. */
export const OWN_DIRS = [HISTORY_DIR, RECORDINGS_DIR, SET_ASIDE_DIR, BACKUPS_DIR] as const;
