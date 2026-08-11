import { useState, useRef, useEffect } from 'react';
import Head from 'next/head';
import styles from '../styles/Home.module.css';

async function readJson(res) {
  const raw = await res.text();
  try {
    return JSON.parse(raw);
  } catch {
    console.error('[chat] /api/chat returned a non-JSON body:', res.status, raw.slice(0, 500));
    return null;
  }
}

export default function Home() {
  const [sources, setSources] = useState([]);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [sourceTitle, setSourceTitle] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [activeIds, setActiveIds] = useState(new Set());
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  function openModal() {
    setSourceTitle('');
    setSourceText('');
    setShowModal(true);
  }

  function addSource() {
    if (!sourceText.trim()) return;
    const title = sourceTitle.trim() || `Source ${sources.length + 1}`;
    setSources(prev => [...prev, { id: Date.now().toString(), title, text: sourceText.trim() }]);
    setShowModal(false);
  }

  function deleteSource(id) {
    setSources(prev => prev.filter(s => s.id !== id));
    setActiveIds(prev => { const n = new Set(prev); n.delete(id); return n; });
  }

  async function sendMessage() {
    const text = input.trim();
    if (!text || loading || sources.length === 0) return;

    const userMsg = { role: 'user', content: text };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    const conversation = nextMessages.filter(m => !m.error);
    setInput('');
    setLoading(true);
    setActiveIds(new Set());
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: conversation.map(m => ({ role: m.role, content: m.content })),
          sources,
        }),
      });
      const data = await readJson(res);

      if (!res.ok || !data?.reply) {
        const reason = data?.error || `Request failed with status ${res.status}.`;
        console.error('[chat] /api/chat failed:', res.status, reason);
        setMessages(prev => [...prev, { role: 'assistant', content: reason, error: true }]);
        return;
      }

      const reply = data.reply;
      const cited = new Set();
      sources.forEach((s, i) => {
        if (reply.toLowerCase().includes(s.title.toLowerCase()) || reply.includes(`Source ${i + 1}`)) {
          cited.add(s.id);
        }
      });
      setActiveIds(cited);
      setMessages(prev => [...prev, { role: 'assistant', content: reply }]);
    } catch (err) {
      console.error('[chat] could not reach /api/chat:', err);
      setMessages(prev => [
        ...prev,
        { role: 'assistant', content: 'Network error. Please check your connection and try again.', error: true },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function retryLast() {
    const lastUser = [...messages].reverse().find(m => m.role === 'user');
    if (!lastUser) return;
    setMessages(prev => prev.filter(m => !m.error));
    setInput(lastUser.content);
  }

  function handleKey(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  }

  function autoResize(e) {
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
  }

  function formatText(text) {
    return text.split('\n\n').filter(Boolean).map((p, i) => {
      const html = p.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`(.+?)`/g, '<code>$1</code>');
      return <p key={i} dangerouslySetInnerHTML={{ __html: html }} />;
    });
  }

  return (
    <>
      <Head>
        <title>Notebook AI</title>
        <meta name="description" content="Chat with your notes and documents" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.0.0/dist/tabler-icons.min.css" />
      </Head>

      <div className={styles.app}>
        {/* Sidebar */}
        <aside className={styles.sidebar}>
          <div className={styles.sidebarHeader}>
            <div className={styles.logo}>
              <i className="ti ti-notebook" aria-hidden="true" />
              <span>Notebook AI</span>
            </div>
          </div>

          <div className={styles.sidebarSection}>
            <p className={styles.sectionLabel}>Sources</p>
          </div>

          <div className={styles.sourcesList}>
            {sources.length === 0 && (
              <p className={styles.noSources}>No sources yet. Add text to get started.</p>
            )}
            {sources.map(s => (
              <div key={s.id} className={`${styles.sourceCard} ${activeIds.has(s.id) ? styles.activeCard : ''}`}>
                <div className={styles.sourceIcon}>
                  <i className="ti ti-file-text" aria-hidden="true" />
                </div>
                <div className={styles.sourceInfo}>
                  <p className={styles.sourceTitle}>{s.title}</p>
                  <p className={styles.sourcePreview}>{s.text.slice(0, 80)}{s.text.length > 80 ? '…' : ''}</p>
                </div>
                <button className={styles.deleteBtn} onClick={() => deleteSource(s.id)} aria-label="Remove source">
                  <i className="ti ti-x" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          <button className={styles.addSourceBtn} onClick={openModal}>
            <i className="ti ti-plus" aria-hidden="true" />
            Add source
          </button>
        </aside>

        {/* Chat */}
        <main className={styles.chatArea}>
          <div className={styles.chatHeader}>
            <h1 className={styles.chatTitle}>Chat</h1>
            <span className={styles.badge}>{sources.length} {sources.length === 1 ? 'source' : 'sources'}</span>
          </div>

          <div className={styles.messages}>
            {messages.length === 0 && (
              <div className={styles.emptyState}>
                <i className="ti ti-message-dots" aria-hidden="true" />
                <h2>Ask about your sources</h2>
                <p>Add sources on the left, then ask anything. Claude answers based only on what you've added.</p>
                {sources.length === 0 && (
                  <button className={styles.emptyAddBtn} onClick={openModal}>
                    <i className="ti ti-plus" aria-hidden="true" /> Add your first source
                  </button>
                )}
              </div>
            )}

            {messages.map((m, i) => (
              <div key={i} className={`${styles.msg} ${m.role === 'user' ? styles.userMsg : styles.assistantMsg}`}>
                <div className={styles.avatar}>
                  {m.role === 'user' ? 'U' : <i className="ti ti-sparkles" aria-hidden="true" />}
                </div>
                <div className={`${styles.bubble} ${m.error ? styles.errorBubble : ''}`}>
                  {m.error ? (
                    <>
                      <p>
                        <i className="ti ti-alert-circle" aria-hidden="true" /> {m.content}
                      </p>
                      <button className={styles.retryBtn} onClick={retryLast}>Retry</button>
                    </>
                  ) : m.role === 'assistant' ? (
                    formatText(m.content)
                  ) : (
                    <p>{m.content}</p>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className={`${styles.msg} ${styles.assistantMsg}`}>
                <div className={styles.avatar}><i className="ti ti-sparkles" aria-hidden="true" /></div>
                <div className={styles.bubble}>
                  <div className={styles.typing}>
                    <span /><span /><span />
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {sources.length === 0 && messages.length > 0 && (
            <div className={styles.warning}>
              <i className="ti ti-alert-triangle" aria-hidden="true" /> Add at least one source before chatting.
            </div>
          )}

          <div className={styles.inputArea}>
            <textarea
              ref={textareaRef}
              className={styles.inputBox}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              onInput={autoResize}
              placeholder={sources.length === 0 ? 'Add a source first…' : 'Ask anything about your sources…'}
              disabled={sources.length === 0}
              rows={1}
            />
            <button
              className={styles.sendBtn}
              onClick={sendMessage}
              disabled={loading || !input.trim() || sources.length === 0}
            >
              <i className="ti ti-send" aria-hidden="true" />
            </button>
          </div>
        </main>
      </div>

      {/* Add Source Modal */}
      {showModal && (
        <div className={styles.overlay} onClick={() => setShowModal(false)}>
          <div className={styles.modal} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2>Add a source</h2>
              <button className={styles.closeBtn} onClick={() => setShowModal(false)} aria-label="Close">
                <i className="ti ti-x" aria-hidden="true" />
              </button>
            </div>
            <input
              className={styles.modalInput}
              type="text"
              placeholder="Title (e.g. Chapter 1, Meeting notes…)"
              value={sourceTitle}
              onChange={e => setSourceTitle(e.target.value)}
              maxLength={80}
              autoFocus
            />
            <textarea
              className={styles.modalTextarea}
              placeholder="Paste your text here…"
              value={sourceText}
              onChange={e => setSourceText(e.target.value)}
              rows={8}
            />
            <p className={styles.charCount}>{sourceText.length.toLocaleString()} characters</p>
            <div className={styles.modalActions}>
              <button className={styles.cancelBtn} onClick={() => setShowModal(false)}>Cancel</button>
              <button className={styles.confirmBtn} onClick={addSource} disabled={sourceText.trim().length < 10}>
                Add source
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
