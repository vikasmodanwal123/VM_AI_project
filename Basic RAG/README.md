# Basic RAG Explorer

This project demonstrates a simple Retrieval-Augmented Generation (RAG) pipeline.

## What it does

- Reads a `.docx` file from `data/`
- Extracts text from the document
- Splits the text into chunks
- Generates embeddings locally using `@chroma-core/default-embed`
- Stores embeddings in a local ChromaDB collection
- Provides a query API that retrieves the top 4 chunks
- Uses GROQ / `openai/gpt-oss-120b` to produce the final answer

## Setup

1. Install dependencies:

```bash
cd "d:/Automation/Basic RAG"
npm install
```

2. Install and start a local Chroma server. On Windows x64, use the Python Chroma server since the Node CLI is not supported.

```bash
# Install the Python Chroma package
python -m pip install chromadb

# Start the Chroma backend directly from the installed script
"C:\Users\HP\AppData\Roaming\Python\Python314\Scripts\chroma.exe" run
```

If you prefer, you can also use the npm helper script:

```bash
npm run chroma:install
npm run chroma:start
```

3. The app now loads `.env` if present and falls back to `.env.example` automatically. If you want local overrides, create a `.env` file.

```bash
copy .env.example .env
```

4. Run everything (Chroma + API + UI) in one command:

```bash
npm run dev:full
```

Use the clean variant only when you hit a port conflict:

```bash
npm run dev:full:clean
```

The clean variant clears common local dev ports (`4100`, `5173`, `5174`, `8000`) before startup.

If you want to run only API + UI (assuming Chroma is already running):

```bash
npm run dev
```

5. Build the React app for production:

```bash
npm run build
```

6. Start the server against the production build:

```bash
npm start
```

7. Open the browser to `http://localhost:5173`

## Notes

- The current doc path is `data/VWO Project Requirement API Testing ( HLR).docx`.
- If you prefer a PDF file, update `src/server/rag.js` to use `pdf-parse` instead of `mammoth`.

## GitHub Showcase

- Project framework doc: `framework.md`
- GitHub UI HTML page: `github-ui.html`
