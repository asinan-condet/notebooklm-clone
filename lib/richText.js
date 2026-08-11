export function toParagraphHtml(text) {
  return text
    .split('\n\n')
    .filter(Boolean)
    .map(p =>
      p.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`(.+?)`/g, '<code>$1</code>')
    );
}
