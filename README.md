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

### Tests

```bash
npm test              # run the unit tests
npm run test:coverage # run them with a coverage report
```

## How it works

- Sources are stored in React state (client-side)
- Chat messages are sent to `/api/chat`, a serverless function that calls the Anthropic API
- Your API key never leaves the server
