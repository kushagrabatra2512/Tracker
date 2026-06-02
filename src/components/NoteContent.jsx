// Renders lightweight markdown into React elements.
// Syntax: # H1  ## H2  ### H3  - bullet  * bullet  1. 2. 3. ordered
//         - [ ] unchecked  - [x] checked  **bold**  _italic_  ~~strikethrough~~
//         `inline code`  ==highlight==  [link](url)
//         > blockquote   ---  horizontal rule
//         ``` code block ```

function renderInline(text) {
  // Process inline markdown: bold, italic, strikethrough, inline code, highlight, links
  const parts = text.split(
    /(`[^`\n]+`|\*\*[^*\n]+\*\*|_[^_\n]+_|~~[^~\n]+~~|==[^=\n]+=={1,2}|\[[^\]]+\]\([^)]+\))/g
  );
  return parts.map((part, i) => {
    // Inline code
    if (/^`[^`]+`$/.test(part))
      return <code key={i}>{part.slice(1, -1)}</code>;
    // Bold
    if (/^\*\*[^*]+\*\*$/.test(part))
      return <strong key={i} className="font-semibold text-slate-900">{part.slice(2, -2)}</strong>;
    // Italic
    if (/^_[^_]+_$/.test(part))
      return <em key={i} className="italic text-slate-600">{part.slice(1, -1)}</em>;
    // Strikethrough
    if (/^~~[^~]+~~$/.test(part))
      return <del key={i}>{part.slice(2, -2)}</del>;
    // Highlight
    if (/^==[^=]+=={1,2}$/.test(part))
      return <mark key={i}>{part.replace(/^==|==$/g, '')}</mark>;
    // Link
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch)
      return (
        <a key={i} href={linkMatch[2]} target="_blank" rel="noopener noreferrer">
          {linkMatch[1]}
        </a>
      );
    return part || null;
  });
}

export default function NoteContent({ text, className = '' }) {
  if (!text?.trim()) return null;

  const lines = text.split('\n');
  const out   = [];
  let bullets   = null;
  let ordered   = null;
  let checklist = null;
  let blockquoteLines = null;
  let codeBlock = null;
  let k = 0;

  const flushBullets = () => {
    if (!bullets) return;
    out.push(
      <ul key={k++} className="my-2 space-y-1.5 pl-0">
        {bullets.map((item, i) => (
          <li key={i} className="flex items-start gap-2">
            <span className="mt-[7px] w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
            <span className="text-sm text-slate-700 leading-relaxed">{renderInline(item)}</span>
          </li>
        ))}
      </ul>
    );
    bullets = null;
  };

  const flushOrdered = () => {
    if (!ordered) return;
    out.push(
      <ol key={k++} className="my-2 space-y-1.5 pl-0 list-none">
        {ordered.map((item, i) => (
          <li key={i} className="flex items-start gap-2">
            <span className="mt-0.5 min-w-[1.25rem] text-xs font-bold text-indigo-500 shrink-0 tabular-nums text-right leading-[1.6]">
              {i + 1}.
            </span>
            <span className="text-sm text-slate-700 leading-relaxed">{renderInline(item)}</span>
          </li>
        ))}
      </ol>
    );
    ordered = null;
  };

  const flushChecklist = () => {
    if (!checklist) return;
    out.push(
      <div key={k++} className="my-2 space-y-1">
        {checklist.map((item, i) => (
          <div key={i} className="checklist-item">
            <span className={`checklist-box ${item.checked ? 'checked' : ''}`} />
            <span className={`text-sm leading-relaxed checklist-text ${item.checked ? 'checked' : 'text-slate-700'}`}>
              {renderInline(item.text)}
            </span>
          </div>
        ))}
      </div>
    );
    checklist = null;
  };

  const flushBlockquote = () => {
    if (!blockquoteLines) return;
    out.push(
      <blockquote key={k++}>
        {blockquoteLines.map((line, i) => (
          <p key={i} className="text-sm leading-relaxed">{renderInline(line)}</p>
        ))}
      </blockquote>
    );
    blockquoteLines = null;
  };

  const flushAll = () => { flushBullets(); flushOrdered(); flushChecklist(); flushBlockquote(); };

  lines.forEach(line => {
    // Code block fence (``` or ```)
    if (/^```/.test(line)) {
      if (codeBlock === null) {
        flushAll();
        codeBlock = [];
      } else {
        // End code block
        out.push(
          <pre key={k++}>
            <code>{codeBlock.join('\n')}</code>
          </pre>
        );
        codeBlock = null;
      }
      return;
    }

    // Inside code block — collect lines raw
    if (codeBlock !== null) {
      codeBlock.push(line);
      return;
    }

    // Headings
    if (line.startsWith('# ')) {
      flushAll();
      out.push(
        <h1 key={k++} className="text-lg font-extrabold text-slate-900 mt-4 mb-1.5 leading-tight first:mt-0">
          {renderInline(line.slice(2))}
        </h1>
      );
    } else if (line.startsWith('## ')) {
      flushAll();
      out.push(
        <h2 key={k++} className="text-base font-bold text-slate-800 mt-3 mb-1 leading-tight first:mt-0">
          {renderInline(line.slice(3))}
        </h2>
      );
    } else if (line.startsWith('### ')) {
      flushAll();
      out.push(
        <h3 key={k++} className="text-sm font-bold text-slate-700 mt-2.5 mb-0.5 leading-tight first:mt-0">
          {renderInline(line.slice(4))}
        </h3>
      );
    }
    // Checklist items: - [ ] or - [x]
    else if (/^- \[([ x])\] /.test(line)) {
      flushBullets(); flushOrdered(); flushBlockquote();
      if (!checklist) checklist = [];
      const isChecked = line[3] === 'x';
      checklist.push({ checked: isChecked, text: line.slice(6) });
    }
    // Bullet lists
    else if (/^[-*] /.test(line)) {
      flushOrdered(); flushChecklist(); flushBlockquote();
      if (!bullets) bullets = [];
      bullets.push(line.slice(2));
    }
    // Ordered lists
    else if (/^\d+\. /.test(line)) {
      flushBullets(); flushChecklist(); flushBlockquote();
      if (!ordered) ordered = [];
      ordered.push(line.replace(/^\d+\. /, ''));
    }
    // Blockquote
    else if (/^> /.test(line)) {
      flushBullets(); flushOrdered(); flushChecklist();
      if (!blockquoteLines) blockquoteLines = [];
      blockquoteLines.push(line.slice(2));
    }
    // Horizontal rule
    else if (/^---+$/.test(line.trim())) {
      flushAll();
      out.push(<hr key={k++} />);
    }
    // Empty line
    else if (line.trim() === '') {
      flushAll();
      out.push(<div key={k++} className="h-1.5" />);
    }
    // Regular paragraph
    else {
      flushAll();
      out.push(
        <p key={k++} className="text-sm text-slate-700 leading-[1.75]">
          {renderInline(line)}
        </p>
      );
    }
  });

  // If a code block was never closed, flush it anyway
  if (codeBlock !== null) {
    out.push(
      <pre key={k++}>
        <code>{codeBlock.join('\n')}</code>
      </pre>
    );
  }

  flushAll();
  return <div className={`note-content ${className}`}>{out}</div>;
}
