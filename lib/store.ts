interface StoredFile {
  buffer: Buffer;
  filename: string;
  createdAt: number;
}

// In-memory cache for converted documents (cleared after 15 minutes)
const documentStore = new Map<string, StoredFile>();

// Clean up files older than 15 minutes periodically
const TTL_MS = 15 * 60 * 1000;

function cleanupOldFiles() {
  const now = Date.now();
  for (const [id, file] of documentStore.entries()) {
    if (now - file.createdAt > TTL_MS) {
      documentStore.delete(id);
    }
  }
}

export function saveConvertedDocument(
  id: string,
  buffer: Buffer,
  filename: string
): void {
  cleanupOldFiles();
  documentStore.set(id, {
    buffer,
    filename,
    createdAt: Date.now(),
  });
}

export function getConvertedDocument(id: string): StoredFile | undefined {
  cleanupOldFiles();
  return documentStore.get(id);
}
