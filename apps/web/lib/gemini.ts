import { GoogleGenAI } from "@google/genai";

const PROMPT = `These images are vertical slices of one framed screen capture, in order from top to bottom.
Write Markdown that preserves the headings, tables, labels, and numbers you can see.
If a chart is visible, include a table of the values you can read.
Do not invent rows, prices, or labels.
Skip surrounding browser chrome that is not part of the framed content.`;

export async function ocrSlices(images: string[]) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Add GEMINI_API_KEY before OCR can run.");
  const ai = new GoogleGenAI({ apiKey: key });
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [
      {
        role: "user",
        parts: [
          { text: PROMPT },
          ...images.map((data) => ({ inlineData: { mimeType: "image/png", data } })),
        ],
      },
    ],
  });
  return (response.text ?? "").trim();
}
