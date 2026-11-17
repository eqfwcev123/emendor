export function payloadMarkdown(markdown: string, sliceCount: number, sourceUrl: string) {
  const note =
    sliceCount === 1
      ? "1 image slice is on the clipboard with this text."
      : `${sliceCount} image slices. Paste them in order with the Copy slice buttons.`;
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

export async function copyPayload(markdown: string, slice: HTMLCanvasElement | null) {
  const text = new Blob([markdown], { type: "text/plain" });
  if (!slice) {
    await navigator.clipboard.writeText(markdown);
    return "Copied.";
  }
  const png = await canvasToPng(slice);
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/plain": text,
        "image/png": png,
      }),
    ]);
    return "Copied.";
  } catch {
    await navigator.clipboard.writeText(markdown);
    return "Copied the text. Use the slice buttons for the image.";
  }
}

export async function copyImage(canvas: HTMLCanvasElement) {
  const png = await canvasToPng(canvas);
  await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
}
