export const TAGS = new Set('a span br center em strong b i u s sub sup small p div blockquote ul ol li hr code pre table thead tbody tr th td h1 h2 h3 h4 h5 h6'.split(' '));

// Mark writes phrases such as <this other person>. A browser reads them as unknown tags and hides the words.
// In Markdown, a tag after an odd number of backslashes is escaped already, so it is left alone. In HTML a backslash means nothing.
export const keepAngleWords = (s, { markdown = true } = {}) =>
  s.replace(/(\\*)<(\/?)([a-zA-Z][\w-]*)(?!\w*:)/g, (m, slashes, _s, tag) => ((markdown && slashes.length % 2) || TAGS.has(tag.toLowerCase()) ? m : m.replace('<', '&lt;')));
