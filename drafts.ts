// Metadata and project blobs commit together. Listing recent drafts never
// loads their CAD bytes. Each editor session owns its own random key.
export type Draft = {
  id: string;
  title: string;
  updated: number;
  count: number;
  size: number;
  cad: boolean;
};

function transaction<T>(
  mode: IDBTransactionMode,
  run: (list: IDBObjectStore, files: IDBObjectStore) => IDBRequest<T>,
) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open("machinesim-drafts", 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore("list");
      open.result.createObjectStore("files");
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      let tx: IDBTransaction | undefined;
      try {
        tx = db.transaction(["list", "files"], mode);
        const req = run(tx.objectStore("list"), tx.objectStore("files"));
        tx.oncomplete = () => resolve(req.result);
        tx.onabort = () => reject(tx?.error);
      } catch (error) {
        tx?.abort();
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

export const drafts = {
  async recent(): Promise<Draft[]> {
    const items: Draft[] = await transaction("readonly", (list) =>
      list.getAll(),
    );
    return items.sort((a, b) => b.updated - a.updated);
  },
  async read(id: string) {
    const file = await transaction("readonly", (_, files) => files.get(id));
    if (!(file instanceof Blob)) throw Error("Unavailable draft");
    return file;
  },
  write(meta: Draft, file: Blob) {
    return transaction("readwrite", (list, files) => {
      files.put(file, meta.id);
      return list.put(meta, meta.id);
    });
  },
  remove({ id, updated }: Draft) {
    return transaction("readwrite", (list, files) => {
      // Never delete an edit saved by another tab after the list opened.
      const check = list.get(id);
      check.onsuccess = () => {
        if (check.result?.updated !== updated) {
          list.transaction.abort();
          return;
        }
        files.delete(id);
        list.delete(id);
      };
      return check;
    });
  },
};
