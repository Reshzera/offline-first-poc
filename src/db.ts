import { openDB, IDBPDatabase } from 'idb';

export type Note = {
  id: string;
  title: string;
  content: string;
  updatedAt: number;
  syncStatus: 'synced' | 'pending' | 'error';
  version: number;
};

export type OutboxItem = {
  id: string;
  noteId: string;
  op: 'create' | 'update' | 'delete';
  payload: Partial<Note>;
  createdAt: number;
};

type OfflineDB = {
  notes: Note;
  outbox: OutboxItem;
};

let dbPromise: Promise<IDBPDatabase<OfflineDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<OfflineDB>('offline-first-notes', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('notes')) {
          db.createObjectStore('notes', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('outbox')) {
          const outbox = db.createObjectStore('outbox', { keyPath: 'id' });
          outbox.createIndex('by_noteId', 'noteId', { unique: false });
        }
      }
    });
  }
  return dbPromise;
}

export async function getAllNotes() {
  const db = await getDb();
  const notes = await db.getAll('notes');
  return notes.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function putNote(note: Note) {
  const db = await getDb();
  await db.put('notes', note);
}

export async function deleteNote(noteId: string) {
  const db = await getDb();
  await db.delete('notes', noteId);
}

export async function setNoteStatus(noteId: string, status: Note['syncStatus']) {
  const db = await getDb();
  const note = await db.get('notes', noteId);
  if (note) {
    note.syncStatus = status;
    await db.put('notes', note);
  }
}

export async function getOutbox(): Promise<OutboxItem[]> {
  const db = await getDb();
  const items = await db.getAll('outbox');
  return items.sort((a, b) => a.createdAt - b.createdAt);
}

export async function enqueueOutboxItem(item: OutboxItem) {
  const db = await getDb();
  const tx = db.transaction('outbox', 'readwrite');
  const store = tx.objectStore('outbox');
  const index = store.index('by_noteId');
  let cursor = await index.openCursor(item.noteId);

  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }

  await store.put(item);
  await tx.done;
}

export async function deleteOutboxItem(id: string) {
  const db = await getDb();
  await db.delete('outbox', id);
}

export async function getOutboxCount() {
  const db = await getDb();
  return db.count('outbox');
}
