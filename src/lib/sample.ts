// The sample is kept separate from the imported screenshots.
export async function loadExample() {
  const wallpaper = new Image();
  wallpaper.src = import.meta.env.BASE_URL + "fuji.webp";
  await Promise.all([wallpaper.decode(), document.fonts.load('500 16px "Inter Variable"')]);
  const canvas = document.createElement("canvas");
  canvas.width = 1206;
  canvas.height = 2622;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(3, 3);
  ctx.drawImage(wallpaper, 0, 0, 402, 874);
  ctx.fillStyle = "white";
  ctx.textAlign = "center";
  ctx.font = '530 20px "Inter Variable", sans-serif';
  ctx.fillText("Monday, April 6", 201, 109);
  ctx.font = '570 112px "Inter Variable", sans-serif';
  ctx.letterSpacing = "-6px";
  ctx.fillText("9:41", 198, 202);
  const fill = (path: string) => ctx.fill(new Path2D(path));
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.roundRect(291 + i * 4.8, 32 - i * 2.4, 3.6, 4 + i * 2.4, 1);
    ctx.fill();
  }
  fill(
    "M313 27 Q321 20 329 27 L327 29 Q321 24 315 29Z M316 30.5 Q321 26 326 30.5 L324 33 Q321 30.5 318 33Z M319 34 Q321 32 323 34 L321 36Z",
  );
  ctx.strokeStyle = "#ffffffa8";
  ctx.beginPath();
  ctx.roundRect(333, 24, 24, 12, 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(334.5, 25.5, 21, 9, 2.5);
  ctx.roundRect(358.5, 28, 1.5, 4, 1);
  ctx.fill();
  for (const x of [66, 336]) {
    ctx.fillStyle = "#10132168";
    ctx.beginPath();
    ctx.arc(x, 796, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "white";
    ctx.save();
    ctx.translate(x, 796);
    if (x === 66) {
      fill("M-6 -12H6V-9H-6Z M-6 -7H6L3 -2V9Q3 13 0 13T-3 9V-2Z");
      ctx.fillStyle = "#44485e";
      ctx.beginPath();
      ctx.roundRect(-1.5, 0, 3, 6, 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.roundRect(-12, -7, 24, 17, 4);
      ctx.roundRect(-6, -10, 12, 7, 3);
      ctx.fill();
      ctx.strokeStyle = "#545d79";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 1, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.beginPath();
  ctx.roundRect(131, 859, 140, 5, 3);
  ctx.fill();
  return canvas;
}
