# Repository Guidelines

## Project Structure & Module Organization
ScaleOps collateral lives flat at the repo root for quick diffing. HTML snapshots (`scaleops_*.html`, `product_*.html`, `blog_k8s134.html`) mirror public pages—add new captures beside their closest peer with descriptive names. JSON exports (`reddit_*.json`) hold social-listening threads and should stay immutable; add a new timestamped file instead of editing history. Markdown/TXT briefs such as `scaleops-competitive-analysis.md` stay in the same layout, while `.claude/` is agent scratch space and should remain lightweight.

## Build, Test, and Development Commands
- `python3 -m http.server 4100` (run from the repo root) serves the entire folder; open `http://localhost:4100/scaleops_home.html` or another page to preview text, assets, and embeds.
- `python3 -m json.tool reddit_pricing.json` validates JSON dumps and produces a normalized diff; swap in any `reddit_*.json` file before committing.
- `rg -n "keyword" product_*.html` (adjust the glob for `scaleops_*` or other groups) keeps terminology or CTA changes synchronized across related pages.

## Coding Style & Naming Conventions
Keep HTML in the minified form captured from the live site: edit only the portions you have to, keep double quotes, and avoid reflowing whitespace so syncs stay clean. Markdown briefs use ATX headings, sentence-case titles, and ~80-character paragraphs. JSON stays 2-space indented with predictable key ordering; name new artifacts with intent-revealing prefixes such as `reddit_cost-report-20250115.json`.

## Testing Guidelines
There is no automated suite, so depend on targeted manual checks. Preview HTML updates with the local server on mobile, tablet, and desktop widths and confirm analytics scripts still load. Validate every JSON edit with `python3 -m json.tool` or `jq`, then spot-check the key fields referenced in your analysis. Cite sources directly inside briefs so reviewers can re-open the material.

## Commit & Pull Request Guidelines
Recent history (`Update n8n deployment and ingress configurations`, `Add session notes for 2025-11-03`) favors short, imperative commit subjects (<70 chars) with optional detail bodies. Follow that style, grouping related edits together. Pull requests should state intent, list primary files, link the driving ticket or brief, and include before/after screenshots or copy snippets for visual work. Wait for at least one approval plus the manual checks above before merging to `main`.

## Security & Configuration Tips
HTML snapshots already embed production analytics IDs—keep them untouched and never paste personal API keys, cookies, or customer data. Scrub PII from new JSON exports, and encrypt any temporary sensitive bundle with passphrases shared out-of-band.
