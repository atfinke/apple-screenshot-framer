export type BezelFileOption = {
  id: string;
  label: string;
  file: File;
};

type FileSystemEntryLike = {
  isDirectory: boolean;
  isFile: boolean;
  name: string;
};

type FileSystemFileEntryLike = FileSystemEntryLike & {
  file: (success: (file: File) => void, failure?: (error: DOMException) => void) => void;
};

type FileSystemDirectoryEntryLike = FileSystemEntryLike & {
  createReader: () => {
    readEntries: (
      success: (entries: FileSystemEntryLike[]) => void,
      failure?: (error: DOMException) => void,
    ) => void;
  };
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
  const entries: FileSystemEntryLike[] = [];
  for (const item of Array.from(dataTransfer.items)) {
    const entry = (
      item as DataTransferItem & {
        webkitGetAsEntry?: () => unknown;
      }
    ).webkitGetAsEntry?.() as FileSystemEntryLike | null | undefined;
    if (entry) {
      entries.push(entry);
    }
  }

  if (!entries.length) {
    return Array.from(dataTransfer.files);
  }

  const nestedFiles = await Promise.all(entries.map((entry) => readDroppedEntry(entry)));
  return nestedFiles.flat();
}

async function readDroppedEntry(entry: FileSystemEntryLike): Promise<File[]> {
  if (entry.isFile) {
    return [await readDroppedFile(entry as FileSystemFileEntryLike)];
  }

  if (!entry.isDirectory) {
    return [];
  }

  const children = await readDroppedDirectory(entry as FileSystemDirectoryEntryLike);
  const nestedFiles = await Promise.all(children.map((child) => readDroppedEntry(child)));
  return nestedFiles.flat();
}

function readDroppedFile(entry: FileSystemFileEntryLike) {
  const { promise, resolve, reject } = Promise.withResolvers<File>();
  entry.file(resolve, reject);
  return promise;
}

function readDroppedDirectory(entry: FileSystemDirectoryEntryLike) {
  const reader = entry.createReader();
  const entries: FileSystemEntryLike[] = [];
  const { promise, resolve, reject } = Promise.withResolvers<FileSystemEntryLike[]>();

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
