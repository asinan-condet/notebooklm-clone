import styles from '../styles/Home.module.css';
import Icon from './Icon';
import { toParagraphHtml } from '../lib/richText';

function Bubble({ role, content }) {
  if (role === 'user') return <p>{content}</p>;
  return toParagraphHtml(content).map((html, i) => (
    <p key={i} dangerouslySetInnerHTML={{ __html: html }} />
  ));
}

export default function ChatMessage({ role, content, children }) {
  const isUser = role === 'user';
  return (
    <div className={`${styles.msg} ${isUser ? styles.userMsg : styles.assistantMsg}`}>
      <div className={styles.avatar}>{isUser ? 'U' : <Icon name="sparkles" />}</div>
      <div className={styles.bubble}>{children ?? <Bubble role={role} content={content} />}</div>
    </div>
  );
}
