export function payloadMarkdown(markdown: string, sliceCount: number, sourceUrl: string) {
  const note = sliceCount > 1 ? `This text goes with ${sliceCount} image slices, in order.` : "";
  return [`Source: ${sourceUrl}`, markdown.trim(), note].filter((part) => part.length > 0).join("\n\n");
}

export function canvasToPng(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error("Could not encode the image."));
      else resolve(blob);
    }, "image/png");
  });
}

/**
 * Chat apps take one thing per paste, and they take the text whenever there is
 * any, so the image and the text are copied one after the other: every slice
 * first, then the text. Returns the clipboard writes in that order.
 */
export function copySteps(sliceCount: number) {
  return [...Array.from({ length: sliceCount }, (_, index) => ({ kind: "image" as const, index })), { kind: "text" as const }];
}

export function copyLabel(step: number, sliceCount: number) {
  if (step >= sliceCount) return "Copy text";
  return sliceCount === 1 ? "Copy image" : `Copy image ${step + 1} of ${sliceCount}`;
}

export function copyStatus(step: number, sliceCount: number, key: string) {
  if (step >= sliceCount) return "Text copied. Paste it with the image and send.";
  const what = sliceCount === 1 ? "Image copied" : `Image ${step + 1} of ${sliceCount} copied`;
  const next = step + 1 < sliceCount ? "the next image" : "the text";
  return `${what}. Paste it into your chat, then press ${key} again for ${next}.`;
}

export async function copyText(text: string) {
  await navigator.clipboard.writeText(text);
}

export async function copyImage(canvas: HTMLCanvasElement) {
  const png = await canvasToPng(canvas);
  await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
}
