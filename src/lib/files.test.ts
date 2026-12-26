import { describe, expect, it, vi } from "vitest";

import { getFilesFromDataTransfer } from "./files";

function directory(...batches: unknown[][]) {
  return {
    isDirectory: true,
    createReader: () => ({
      readEntries: (resolve: (entries: unknown[]) => void) => resolve(batches.shift() ?? []),
    }),
  };
}

function fileEntry(file: File) {
  return { isFile: true, file: (resolve: (file: File) => void) => resolve(file) };
}

describe("getFilesFromDataTransfer", () => {
  it("uses a dropped WebKit file even when its filesystem path is unreadable", async () => {
    const shot = new File(["image"], "shot.png");
    const read = vi.fn(() => {
      throw new Error("Path does not exist");
    });
    const transfer = {
      items: [{ kind: "file", webkitGetAsEntry: () => ({ isFile: true, file: read }) }],
      files: [shot],
    } as unknown as DataTransfer;
    expect(await getFilesFromDataTransfer(transfer)).toEqual([shot]);
    expect(read).not.toHaveBeenCalled();
  });

  it("keeps loose files and all batches of nested folders in drop order", async () => {
    const [first, nested, next, last] = ["1.png", "2.jpg", "3.psd", "4.psd"].map(
      (name) => new File([], name),
    );
    const folder = directory([directory([fileEntry(nested)])], [fileEntry(next)]);
    const transfer = {
      items: [
        { kind: "file", getAsFile: () => first },
        { kind: "string" },
        { kind: "file", webkitGetAsEntry: () => folder },
        { kind: "file", getAsFile: () => null, webkitGetAsEntry: () => fileEntry(last) },
      ],
    } as unknown as DataTransfer;
    const files = await getFilesFromDataTransfer(transfer);
    expect(files.map((file) => file.name)).toEqual(["1.png", "2.jpg", "3.psd", "4.psd"]);
  });
});
