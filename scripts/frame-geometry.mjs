import { PNG } from "pngjs";

export function rotateRectClockwise(rect, sourceSize) {
  return {
    left: sourceSize.height - (rect.top + rect.height),
    top: rect.left,
    width: rect.height,
    height: rect.width,
  };
}

export function rotatePngClockwise(source) {
  const rotated = new PNG({ width: source.height, height: source.width });

  for (let y = 0; y < source.height; y += 1) {
    for (let x = 0; x < source.width; x += 1) {
      const sourceIndex = (y * source.width + x) * 4;
      const rotatedX = source.height - 1 - y;
      const rotatedY = x;
      const rotatedIndex = (rotatedY * rotated.width + rotatedX) * 4;

      rotated.data[rotatedIndex] = source.data[sourceIndex];
      rotated.data[rotatedIndex + 1] = source.data[sourceIndex + 1];
      rotated.data[rotatedIndex + 2] = source.data[sourceIndex + 2];
      rotated.data[rotatedIndex + 3] = source.data[sourceIndex + 3];
    }
  }

  return rotated;
}
