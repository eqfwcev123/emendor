# Chrome Web Store listing

Paste each field into the Chrome Web Store Developer Dashboard. Images are in
this folder; regenerate them after UI changes with:

    pnpm build:extension && STORE_SHOTS=1 npx playwright test e2e/store-shots.spec.ts

---

## Store listing tab

**Name** (from the manifest)

    Emendor

**Summary**: 132 characters max. This is also the manifest `description`.

    Capture any part of a web page as an image and clean text for your AI chat, with emails, phone numbers and API keys blacked out.

**Description**: plain text; the store keeps line breaks but not Markdown.

```
Show your AI chat exactly what you're looking at.

Screenshots lose the text. Copy and paste loses the layout. Emendor gives you both: frame any part of a page and you get a clean image plus the page's text as Markdown, ready to paste into ChatGPT, Claude, Gemini or any other chat.

HOW IT WORKS
1. Press Ctrl+Shift+X (Command+Shift+X on a Mac), or click the Emendor button.
2. Pick what to capture:
   • Box: drag a rectangle.
   • Circle: draw a loop around what matters, like circling it on paper.
   • Element: hover and click a card, table or panel. ↑ and ↓ widen or narrow the pick.
   • Scrolling page: capture a whole long page, stitched into images in order.
3. Copy the image, paste it into your chat, then copy the text and paste that too.

SECRETS HIDDEN BEFORE YOU COPY
Emails, phone numbers, card numbers and API keys are found and blacked out automatically, in both the image and the text. The side panel shows what was hidden, and one click shows or hides it again. Add your own black boxes with the Redact tool.

TEXT THAT MATCHES THE IMAGE
Headings, lists and tables come through as Markdown, so the AI reads real numbers instead of guessing from pixels. The panel shows exactly what will be pasted.

READ TEXT FROM IMAGES (OPTIONAL)
For charts, canvas apps and screenshots inside pages, Read text uses Google's Gemini to turn the image into text. It uses your own free Gemini API key, which stays in your browser.

PRIVATE BY DEFAULT
• No account needed.
• Captures are made and kept in your browser, and discarded when you close the editor.
• No ads, analytics or tracking.
• The only thing ever sent anywhere is Read text, when you press it, straight to Google with your key.

Also in the editor: crop, undo and redo, and per-image copy buttons for long captures.

Privacy policy: https://<your domain>/privacy
```

**Category**: Productivity › Tools. (If the dashboard's list differs, pick the
closest productivity category; Developer Tools also fits.)

**Language**: English.

**Images**

| Field | File |
|---|---|
| Store icon, 128 × 128 | `apps/extension/public/icon/128.png` |
| Screenshots, 1280 × 800, in this order | `screenshots/1-editor.png`, `2-element.png`, `3-circle.png`, `4-popup.png` |
| Small promo tile, 440 × 280 | `promo-small-440x280.png` |
| Marquee promo tile, 1400 × 560 | Optional; skip for now. |

The screenshots use a made-up company ("Northwind", `e2e/pages/store-demo.html`)
and show no real people, sites or chat apps.

**Official URL / Homepage**: your deployed web app, for example `https://<your domain>`.

**Support URL**: needed for user questions. Use a contact page or `mailto:` address.

---

## Privacy practices tab

**Single purpose**

    Emendor captures a part of the web page you are viewing as an image and as text, so you can paste both into an AI chat.

**Permission justifications**

| Permission | Justification to paste |
|---|---|
| `activeTab` | Captures the visible part of the tab the user is on, when the user starts a capture with the toolbar button or keyboard shortcut. |
| `tabs` | Finds the active tab and its window to take the screenshot, and keeps capturing the same tab while a scrolling-page capture scrolls it. |
| `scripting` | Injects the capture overlay into the current tab when it was opened before the extension was installed or updated. |
| `storage` | Saves the user's settings in their browser: the starting selection mode, whether automatic redaction is on, and their optional Gemini API key. |
| Host permissions (`<all_urls>`, and the content script on `http://*/*`, `https://*/*`) | The capture overlay must be able to draw over whichever page the user wants to capture and read that page's text for the Markdown. The script stays idle until the user starts a capture; it does not read or send page data otherwise. |

**Remote code**: No, I am not using remote code. (All code ships in the package.
Gemini returns text only, which is displayed, never run.)

**Data usage**: tick only:

- ☑ **Website content**: only when the user presses Read text, the capture
  image is sent to Google's Gemini API with the user's own key, to return the
  text in it.

Leave every other category unticked. The Gemini API key is stored in the
browser and sent only to Google, the service that issued it, to authorise the
user's own request. If a reviewer asks, tick "Authentication information" too;
declaring more than needed is never a rejection reason.

Then tick all three certifications:

- ☑ I do not sell or transfer user data to third parties, outside of the approved use cases.
- ☑ I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- ☑ I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL**: `https://<your domain>/privacy`

---

## Before you submit

- [ ] Deploy the web app so the privacy page has a public URL, then fill in
      `<your domain>` above.
- [ ] Add a contact email to the privacy page (`CONTACT_EMAIL` in
      `apps/web/app/privacy/page.tsx`) and use it as the support contact.
- [ ] Build the package: `pnpm --filter extension exec wxt zip`, then upload the zip from
      `apps/extension/.output/`.
- [ ] Expect a longer review: an extension that runs on every site gets an
      in-depth review. Injecting the overlay only when the user starts a capture
      would remove the need for broad host permissions.
