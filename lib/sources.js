export const SOURCE_PREVIEW_LENGTH = 80;

export function sourceLabel(index) {
  return `Source ${index + 1}`;
}

export function sourceTitle(source, index) {
  return source.title?.trim() || sourceLabel(index);
}

export function sourcePreview(text, length = SOURCE_PREVIEW_LENGTH) {
  return text.length > length ? `${text.slice(0, length)}…` : text;
}

export function buildSourcesContext(sources) {
  return sources
    .map((s, i) => `[${sourceLabel(i)}: ${sourceTitle(s, i)}]\n${s.text}`)
    .join('\n\n---\n\n');
}

export function findCitedSourceIds(sources, reply) {
  const lowerReply = reply.toLowerCase();
  const cited = new Set();
  sources.forEach((s, i) => {
    const title = sourceTitle(s, i);
    if (lowerReply.includes(title.toLowerCase()) || reply.includes(sourceLabel(i))) {
      cited.add(s.id);
    }
  });
  return cited;
}
