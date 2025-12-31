import { Note } from './db';

type ServerNote = Omit<Note, 'syncStatus'>;

const SERVER_LAG_MS = 120;
const FAILURE_RATE = 0.2;
const remoteStore = new Map<string, ServerNote>();

const maybeFail = () => Math.random() < FAILURE_RATE;

function delay() {
  return new Promise((resolve) => setTimeout(resolve, SERVER_LAG_MS));
}

export async function upsertNoteRemote(note: ServerNote) {
  await delay();
  if (maybeFail()) {
    throw new Error('Mock server failed to upsert');
  }
  remoteStore.set(note.id, note);
}

export async function deleteNoteRemote(id: string) {
  await delay();
  if (maybeFail()) {
    throw new Error('Mock server failed to delete');
  }
  remoteStore.delete(id);
}

export function getServerNotes() {
  return Array.from(remoteStore.values());
}
