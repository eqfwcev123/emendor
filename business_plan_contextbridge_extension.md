# Business Plan: Emendor (Browser Extension for LLMs)

## 1. Executive Summary
**Emendor** is a browser extension designed to eliminate the friction between complex web applications and Large Language Models (LLMs) like ChatGPT, Claude, and Gemini. As AI models become the primary workspace for professionals, getting context *into* these models is a massive bottleneck. Current web scrapers fail on visual canvases (Canva, Figma), authenticated internal dashboards (Jira, Salesforce), and anti-bot protected sites. Emendor solves this by leveraging the user's local, authenticated browser session to visually crop, stitch, and convert complex UI into LLM-ready Markdown and Magic Links.

## 2. The Problem
AI users waste countless hours trying to feed accurate context to their LLMs. They currently face three major roadblocks:
*   **The Canvas & JavaScript Barrier:** Web apps built on `<canvas>` (like Canva/Figma) or heavy React dashboards don't expose readable text to standard AI scrapers. 
*   **The Authentication Wall:** AI bots cannot bypass login screens, meaning users cannot share private internal SaaS data or paywalled articles via a simple URL.
*   **The Visual Context Limit:** Taking full-page scrolling screenshots results in massive, unreadable images that break LLM vision encoders. 

## 3. The Solution & Value Proposition
Emendor is an in-browser tool that acts as a "Snipping Tool built specifically for AI." 
*   **For the User:** It provides a dead-simple UI (click, drag, crop) to capture exactly what they want the AI to see, skipping the noise (navbars, ads).
*   **Under the Hood:** It uses a hybrid approach. It checks the DOM for clean text/tables, and falls back to visual screen-slicing for canvases. 
*   **The Output:** It instantly copies a perfectly structured, AI-readable payload to the clipboard, or generates a temporary, bot-friendly "Magic Link" that can be pasted into any LLM.

## 4. Target Market
*   **Primary (Prosumers):** Software Developers, Product Managers, and Designers who use Claude Pro or ChatGPT Plus daily and need to feed it UI designs, server logs, or internal analytics.
*   **Secondary (B2B Teams):** Operations and Finance teams that need to extract data from legacy web apps or SaaS dashboards into AI workflows.

## 5. What We Need to Build (Product Roadmap)

### Phase 1: The Local-Only MVP (Weeks 1-3)
*Goal: Prove the core UX and get initial users with zero server costs.*
*   **Product:** Chrome Extension (Manifest V3).
*   **Core Features:** 
    *   Floating trigger UI (`Cmd+Shift+X`).
    *   "Snip Region" and "Record Scroll" capture modes.
    *   Local editing canvas to crop and redact information.
*   **Handoff:** "Smart Clipboard Payload" — converts captured data to Base64 image slices + raw text and copies directly to the user's clipboard to paste into ChatGPT/Claude.
*   **Tech Stack:** React, Tailwind CSS, Chrome Extension APIs.

### Phase 2: The SaaS Evolution (Weeks 4-8)
*Goal: Introduce monetization and frictionless sharing.*
*   **Product:** Backend API & User Dashboard.
*   **Core Features:**
    *   User authentication & Stripe billing integration.
    *   **Magic Context Links:** Uploading captures to the cloud to generate short URLs (e.g., `ctx.link/abc`) that serve bot-readable Markdown to LLMs.
    *   Advanced backend OCR for messy charts or legacy documents.
*   **Tech Stack:** Next.js (App Router), Supabase (Auth/Database), Cloudflare R2 (Image Storage), Stripe, Gemini 2.5 Flash API (for fast Vision-to-Text).

## 6. Business & Monetization Model
Emendor will operate on a **Freemium Product-Led Growth (PLG)** model. Since Handoff Method A (Clipboard) costs us nothing in server fees, we can offer a generous free tier to drive viral adoption.

*   **Basic Tier (Free):** 
    *   Unlimited local clipping.
    *   Direct clipboard copy (user pays their own LLM fees via their ChatGPT/Claude subscription).
    *   Watermarked or limited scroll captures.
*   **Pro Tier ($9 - $12 / month):**
    *   Unlimited Magic Context Links (hosted by us).
    *   Advanced Cloud OCR (processing complex diagrams into Markdown).
    *   Save context history to the cloud.
*   **Team Tier ($25 / user / month):**
    *   Shared workspace context links (e.g., a PM clips a dashboard, the whole dev team can use that link in their prompts).
    *   SSO and central billing.

## 7. Go-To-Market Strategy
1.  **Launch:** Product Hunt and Hacker News. The pitch: *"Stop taking 10 screenshots to explain a bug to Claude. Capture the whole flow in one click."*
2.  **Community Seeding:** Distribute in high-intent communities (Reddit's r/ChatGPT, r/ClaudeAI, Cursor Discord) where users complain daily about context windows and vision limits.
3.  **Content/SEO:** Publish guides on "How to feed Figma designs to Claude" or "How to bypass ChatGPT login blocks," leading back to the extension.

## 8. Competitive Moat
Why can't OpenAI or Anthropic just build this? They might improve their own desktop apps, but they do not control the browser. Being a lightweight extension that lives *inside* the user's authenticated Chrome session gives Emendor unique, frictionless access to DOM data and session cookies that standalone desktop apps or web scrapers simply cannot achieve.