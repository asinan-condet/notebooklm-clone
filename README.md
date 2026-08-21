# Notebook AI

A NotebookLM-style app — paste in text sources, then chat with them using Claude.

## Deploy to Vercel

### 1. Push to GitHub

```bash
git init
git add .
git commit -m "initial commit"
gh repo create notebooklm-clone --public --push
```

### 2. Deploy on Vercel

1. Go to [vercel.com](https://vercel.com) and sign in
2. Click **Add New → Project**
3. Import your GitHub repo
4. Under **Environment Variables**, add:
   - Key: `ANTHROPIC_API_KEY`
   - Value: your Anthropic API key (from [console.anthropic.com](https://console.anthropic.com))
5. Click **Deploy**

### Local development

```bash
cp .env.example .env.local
# Add your API key to .env.local

npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

### Using another provider (e.g. 9Router)

`/api/chat` calls Anthropic directly by default. Set these in `.env.local` to send requests
somewhere else instead:

| Variable | Meaning |
| --- | --- |
| `AI_BASE_URL` | Upstream origin (default `https://api.anthropic.com`) |
| `AI_API_FORMAT` | `openai` for OpenAI-compatible gateways; anything else uses the Anthropic format |
| `AI_API_KEY` | Key sent upstream (falls back to `ANTHROPIC_API_KEY`) |
| `AI_MODEL` | Model name (default `claude-sonnet-4-20250514`) |

For a [9Router](https://9router.com) gateway running on the same machine:

```bash
AI_BASE_URL=http://127.0.0.1:20128
AI_API_FORMAT=openai
AI_API_KEY=your_router_key
AI_MODEL=your_model
```

9Router listens on localhost, so this only works when the app runs on that same machine —
a Vercel deployment cannot reach it without a publicly reachable gateway URL.

### Tests

```bash
npm test              # run the unit tests
npm run test:coverage # run them with a coverage report
```

## How it works

- Sources are stored in React state (client-side)
- Chat messages are sent to `/api/chat`, a serverless function that calls the Anthropic API (or any configured provider)
- Your API key never leaves the server
