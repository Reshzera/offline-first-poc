import { useEffect, useMemo, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import styles from "./App.module.scss";
import {
  deleteNote,
  enqueueOutboxItem,
  getAllNotes,
  getOutboxCount,
  Note,
  putNote,
} from "./db";
import { syncNow } from "./sync";

const makeId = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return uuidv4();
};

const emptyDraft = { title: "", content: "" };

function App() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [outboxCount, setOutboxCount] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [syncing, setSyncing] = useState(false);

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedId),
    [notes, selectedId]
  );

  useEffect(() => {
    const load = async () => {
      const notes = await getAllNotes();
      const outboxCount = await getOutboxCount();
      setNotes(notes);
      setOutboxCount(outboxCount);
    };
    load();
    verifyConnectivity();
  }, []);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      triggerSync();
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const verifyConnectivity = async () => {
    try {
      const res = await fetch("/", { method: "HEAD", cache: "no-store" });
      setOnline(res.ok);
    } catch {
      setOnline(false);
    }
  };

  const triggerSync = async (force = false) => {
    if (!online && !force) {
      setStatus("Offline: changes stay queued until back online");
      return;
    }
    setSyncing(true);
    try {
      const result = await syncNow(force);
      setStatus(
        result.failures
          ? `Sync completed with ${result.failures} error(s)`
          : result.successes
          ? "Synced successfully"
          : "Nothing to sync"
      );
      setNotes(await getAllNotes());
      setOutboxCount(result.remaining);
      if (result.successes > 0) setOnline(true);
    } catch (err) {
      console.error(err);
      setStatus("Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const handleSelect = (note: Note) => {
    setSelectedId(note.id);
    setDraft({ title: note.title, content: note.content });
  };

  const handleNew = () => {
    setSelectedId(null);
    setDraft(emptyDraft);
  };

  const handleSave = async () => {
    const now = Date.now();
    if (!selectedId) {
      const newNote: Note = {
        id: makeId(),
        title: draft.title || "Untitled",
        content: draft.content,
        updatedAt: now,
        syncStatus: "pending",
        version: 1,
      };
      await putNote(newNote);
      await enqueueOutboxItem({
        id: makeId(),
        noteId: newNote.id,
        op: "create",
        payload: { ...newNote },
        createdAt: now,
      });
      setNotes([newNote, ...notes]);
      setSelectedId(newNote.id);
      setStatus("Saved locally (new)");
    } else {
      const existing = notes.find((n) => n.id === selectedId);
      if (!existing) return;
      const updated: Note = {
        ...existing,
        title: draft.title || "Untitled",
        content: draft.content,
        updatedAt: now,
        syncStatus: "pending",
        version: existing.version + 1,
      };
      await putNote(updated);
      await enqueueOutboxItem({
        id: makeId(),
        noteId: updated.id,
        op: "update",
        payload: { ...updated },
        createdAt: now,
      });
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      setStatus("Saved locally (update)");
    }
    setOutboxCount(await getOutboxCount());
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    await deleteNote(selectedId);
    const now = Date.now();
    await enqueueOutboxItem({
      id: makeId(),
      noteId: selectedId,
      op: "delete",
      payload: {},
      createdAt: now,
    });
    setNotes((prev) => prev.filter((n) => n.id !== selectedId));
    setSelectedId(null);
    setDraft(emptyDraft);
    setOutboxCount(await getOutboxCount());
    setStatus("Deleted locally");
  };

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <div>
          <h1>Offline-first Notes</h1>
          <p>Local-first CRUD with outbox sync</p>
        </div>
        <div className={styles.topActions}>
          <span className={online ? styles.online : styles.offline}>
            {online ? "Online" : "Offline"}
          </span>
          <span className={styles.badge}>Outbox: {outboxCount}</span>
          <button
            onClick={() => triggerSync(true)}
            disabled={syncing || outboxCount === 0}
          >
            {syncing ? "Syncing..." : "Sync"}
          </button>
        </div>
      </header>

      {status && <div className={styles.status}>{status}</div>}

      <main className={styles.grid}>
        <section className={styles.list}>
          <div className={styles.listHeader}>
            <h2>Notes</h2>
            <button onClick={handleNew}>New</button>
          </div>
          {notes.length === 0 && <p className={styles.empty}>No notes yet</p>}
          <ul>
            {notes.map((note) => (
              <li
                key={note.id}
                className={note.id === selectedId ? styles.active : ""}
                onClick={() => handleSelect(note)}
              >
                <div className={styles.noteTitle}>
                  {note.title || "Untitled"}
                </div>
                <div className={styles.noteMeta}>
                  <StatusBadge status={note.syncStatus} />
                  <small>{new Date(note.updatedAt).toLocaleString()}</small>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.editor}>
          <div className={styles.editorHeader}>
            <h2>{selectedNote ? "Edit Note" : "New Note"}</h2>
            <div className={styles.editorActions}>
              <button onClick={handleSave}>Save</button>
              <button onClick={handleDelete} disabled={!selectedId}>
                Delete
              </button>
            </div>
          </div>
          <label>
            Title
            <input
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </label>
          <label>
            Content
            <textarea
              value={draft.content}
              onChange={(e) => setDraft({ ...draft, content: e.target.value })}
              rows={10}
            />
          </label>
        </section>
      </main>
    </div>
  );
}

function StatusBadge({ status }: { status: Note["syncStatus"] }) {
  return <span className={`${styles.badge} ${styles[status]}`}>{status}</span>;
}

export default App;
