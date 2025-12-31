import { deleteOutboxItem, getOutbox, Note, OutboxItem, setNoteStatus } from './db';
import { deleteNoteRemote, upsertNoteRemote } from './mockServer';

export type SyncResult = {
  successes: number;
  failures: number;
  remaining: number;
};

export async function syncNow(force = false): Promise<SyncResult> {
  const outbox = await getOutbox();
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (!isOnline && !force) {
    return { successes: 0, failures: 0, remaining: outbox.length };
  }

  let successes = 0;
  let failures = 0;

  for (const item of outbox) {
    const handled = await processItem(item);
    if (handled) {
      successes += 1;
      await deleteOutboxItem(item.id);
    } else {
      failures += 1;
    }
  }

  const remaining = failures > 0 ? (await getOutbox()).length : 0;
  return { successes, failures, remaining };
}

async function processItem(item: OutboxItem): Promise<boolean> {
  try {
    if (item.op === 'delete') {
      await deleteNoteRemote(item.noteId);
      return true;
    }
    const payload = { ...(item.payload as Note), id: item.noteId };
    const { syncStatus, ...serverPayload } = payload;
    await upsertNoteRemote(serverPayload);
    await setNoteStatus(item.noteId, 'synced');
    return true;
  } catch (err) {
    await setNoteStatus(item.noteId, 'error');
    console.error('Sync error', err);
    return false;
  }
}
