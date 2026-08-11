import { useState, useRef, useEffect } from 'react';
import Head from 'next/head';
import styles from '../styles/Home.module.css';
import Icon from '../components/Icon';
import ChatMessage from '../components/ChatMessage';
import { findCitedSourceIds, sourceLabel, sourcePreview } from '../lib/sources';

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

  function closeModal() {
    setShowModal(false);
  }

  function addSource() {
    if (!sourceText.trim()) return;
    const title = sourceTitle.trim() || sourceLabel(sources.length);
    setSources(prev => [...prev, { id: Date.now().toString(), title, text: sourceText.trim() }]);
    closeModal();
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
    setInput('');
    setLoading(true);
    setActiveIds(new Set());
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.map(m => ({ role: m.role, content: m.content })),
          sources,
        }),
      });
      const data = await res.json();
      const reply = data.reply || data.error || 'Something went wrong.';

      setActiveIds(findCitedSourceIds(sources, reply));
      setMessages(prev => [...prev, { role: 'assistant', content: reply }]);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Network error. Please try again.' }]);
    } finally {
      setLoading(false);
    }
  }

  function handleKey(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  }

  function autoResize(e) {
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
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
              <Icon name="notebook" />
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
                  <Icon name="file-text" />
                </div>
                <div className={styles.sourceInfo}>
                  <p className={styles.sourceTitle}>{s.title}</p>
                  <p className={styles.sourcePreview}>{sourcePreview(s.text)}</p>
                </div>
                <button className={styles.deleteBtn} onClick={() => deleteSource(s.id)} aria-label="Remove source">
                  <Icon name="x" />
                </button>
              </div>
            ))}
          </div>

          <button className={styles.addSourceBtn} onClick={openModal}>
            <Icon name="plus" />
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
                <Icon name="message-dots" />
                <h2>Ask about your sources</h2>
                <p>Add sources on the left, then ask anything. Claude answers based only on what you've added.</p>
                {sources.length === 0 && (
                  <button className={styles.emptyAddBtn} onClick={openModal}>
                    <Icon name="plus" /> Add your first source
                  </button>
                )}
              </div>
            )}

            {messages.map((m, i) => (
              <ChatMessage key={i} role={m.role} content={m.content} />
            ))}

            {loading && (
              <ChatMessage role="assistant">
                <div className={styles.typing}>
                  <span /><span /><span />
                </div>
              </ChatMessage>
            )}
            <div ref={messagesEndRef} />
          </div>

          {sources.length === 0 && messages.length > 0 && (
            <div className={styles.warning}>
              <Icon name="alert-triangle" /> Add at least one source before chatting.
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
              <Icon name="send" />
            </button>
          </div>
        </main>
      </div>

      {/* Add Source Modal */}
      {showModal && (
        <div className={styles.overlay} onClick={closeModal}>
          <div className={styles.modal} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2>Add a source</h2>
              <button className={styles.closeBtn} onClick={closeModal} aria-label="Close">
                <Icon name="x" />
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
              <button className={styles.cancelBtn} onClick={closeModal}>Cancel</button>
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
