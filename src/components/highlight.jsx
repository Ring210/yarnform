// Line-level syntax colouring for crochet notation.
const TOKEN = /(\/\/.*$)|(\[\s*(?:color|colour|yarn|orient|shape|part|attach|wrap|wear|eye|nose|mouth)\s*:[^\]]*\])|((?:\(\s*\d+\s*(?:sts?|stitches)?\s*\)|=\s*\d+(?:\s*sts?)?)\s*\.?\s*$)|(\b(?:hdcinc|dcinc|inc)\b)|(\b(?:fptr2tog|sc2tog|dc2tog|hdc2tog|invdec|fptrdec|hdcdec|dcdec|dec)\b)|(\b(?:fptr|bptr|pc|hdc|fpdc|bpdc|sc|dc)(?=\b|\d))|(\b(?:magic ring|mr|ch|slst|sl st|sk|turn|join|around)\b)|(\d+)|([[\]()*×]|\bx(?=\s*\d))/gi
const CLASSES = [null, 'tk-comment', 'tk-directive', 'tk-count', 'tk-inc', 'tk-dec', 'tk-stitch', 'tk-special', 'tk-number', 'tk-group']

export function highlight(line) {
  if (/^\s*#/.test(line)) return <span className="tk-comment">{line}</span>
  const out = []
  let last = 0
  const label = line.match(/^\s*(?:rounds?|rnds?|rows?|r)\s*\.?\s*\d+(?:\s*[-–—]\s*(?:rounds?|rnds?|rows?|r)?\s*\d+)?\s*[:.)]/i)
  if (label) {
    out.push(<span key="label" className="tk-label">{label[0]}</span>)
    last = label[0].length
  }
  TOKEN.lastIndex = last
  let m
  while ((m = TOKEN.exec(line))) {
    if (m.index > last) out.push(line.slice(last, m.index))
    const group = CLASSES.findIndex((_, i) => i > 0 && m[i] !== undefined)
    const hex = group === 2 && m[0].match(/#[0-9a-f]{3,6}/i)
    out.push(
      <span key={m.index} className={CLASSES[group]} style={hex ? { textDecoration: `underline 2px ${hex[0]}`, textUnderlineOffset: 3 } : undefined}>
        {m[0]}
      </span>,
    )
    last = m.index + m[0].length
  }
  out.push(line.slice(last))
  return out
}
