export type BezelFileOption = {
  id: string;
  label: string;
  file: File;
};

export function isScreenshotFile(file: File) {
  if (file.type === "image/png" || file.type === "image/jpeg") return true;
  const lower = file.name.toLowerCase();
  return lower.endsWith(".png") || lower.endsWith(".jpg") || lower.endsWith(".jpeg");
}

export function isPsdFile(file: File) {
  return file.name.toLowerCase().endsWith(".psd");
}

export function makeBezelFileOption(file: File): BezelFileOption {
  const relativePath = getRelativePath(file);
  return {
    id: getBezelFileFingerprint(file),
    label: formatBezelFileLabel(relativePath || file.name),
    file,
  };
}

function compareBezelFiles(a: BezelFileOption, b: BezelFileOption) {
  return a.label.localeCompare(b.label);
}

export function mergeBezelFileOptions(existing: BezelFileOption[], imported: BezelFileOption[]) {
  const byId = new Map<string, BezelFileOption>();
  for (const file of existing) {
    byId.set(file.id, file);
  }
  for (const file of imported) {
    byId.set(file.id, file);
  }
  return Array.from(byId.values()).sort(compareBezelFiles);
}

function getBezelFileFingerprint(file: File) {
  return `${getRelativePath(file) || file.name}-${file.size}-${file.lastModified}`;
}

function getRelativePath(file: File) {
  return (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? "";
}

function formatBezelFileLabel(path: string) {
  const parts = path.split("/").filter(Boolean);
  return (parts.length > 1 ? parts.slice(1) : parts).join(" / ");
}

export async function getFilesFromDataTransfer(dataTransfer: DataTransfer) {
  // WebKit can expose a valid File whose filesystem entry has no readable path.
  // Only directory drops require traversing the filesystem.
  const entries = Array.from(dataTransfer.items)
    .filter((item) => item.kind === "file")
    .map((item) => ({ item, entry: item.webkitGetAsEntry?.() }));

  if (!entries.some(({ entry }) => entry?.isDirectory)) {
    return Array.from(dataTransfer.files);
  }

  // Capture top-level files synchronously while the drag data store is readable.
  const nestedFiles = await Promise.all(
    entries.map(({ item, entry }) => {
      if (entry?.isDirectory) return readDroppedEntry(entry);
      const file = item.getAsFile();
      if (!file && entry) return readDroppedEntry(entry);
      return Promise.resolve(file ? [file] : []);
    }),
  );
  return nestedFiles.flat();
}

async function readDroppedEntry(entry: FileSystemEntry): Promise<File[]> {
  if (entry.isFile) {
    return [await readDroppedFile(entry as FileSystemFileEntry)];
  }

  if (!entry.isDirectory) {
    return [];
  }

  const children = await readDroppedDirectory(entry as FileSystemDirectoryEntry);
  const nestedFiles = await Promise.all(children.map((child) => readDroppedEntry(child)));
  return nestedFiles.flat();
}

function readDroppedFile(entry: FileSystemFileEntry) {
  const { promise, resolve, reject } = Promise.withResolvers<File>();
  entry.file(resolve, reject);
  return promise;
}

function readDroppedDirectory(entry: FileSystemDirectoryEntry) {
  const reader = entry.createReader();
  const entries: FileSystemEntry[] = [];
  const { promise, resolve, reject } = Promise.withResolvers<FileSystemEntry[]>();

  function readNextBatch() {
    reader.readEntries((batch) => {
      if (!batch.length) {
        resolve(entries);
        return;
      }
      entries.push(...batch);
      readNextBatch();
    }, reject);
  }

  readNextBatch();
  return promise;
}
