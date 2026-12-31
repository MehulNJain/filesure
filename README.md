# Tarangini Packaging: the story in its filings

A one-page site that turns a made-up company's government filings into a story a business owner can read in a minute.

```
npm install
npm run dev      # local dev server
npm test         # core logic tests
npm run build    # production build → dist/ (Netlify runs this, see netlify.toml)
```

## Layers

| Folder | Job | Knows about |
| --- | --- | --- |
| `src/core/` | Domain: cleans filings, finds data problems, builds the yearly story. Pure TypeScript, no React. | nothing else |
| `src/data/` | Loads `filings.json` (bundled at build time). | core types |
| `src/ui/` | React components that display the story. | core + data |

Every data problem is detected in `src/core/clean.ts`, which records what was found and how it was handled. The page renders those records, so the explanation always matches the fix.
