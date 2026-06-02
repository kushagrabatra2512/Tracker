import { useRef, useState, useCallback } from 'react';
import {
  Bold, Italic, List, ListOrdered, Code, Quote, Minus,
  Strikethrough, Highlighter, CheckSquare, Eye, EyeOff,
  Link as LinkIcon
} from 'lucide-react';
import NoteContent from './NoteContent';

// ─── Paste: HTML → markdown ───────────────────────────────────────────────────
// Converts clipboard HTML to lightweight markdown.
// Preserves: headings, unordered bullets, ordered lists, bold, italic.
// Everything else is reduced to plain text.

function resolveHeadingLevel(node) {
  const tag = node.tagName?.toLowerCase() ?? '';
  if (tag === 'h1') return 1;
  if (tag === 'h2') return 2;
  if (tag === 'h3') return 3;
  if (tag === 'h4' || tag === 'h5' || tag === 'h6') return 3;

  const role  = node.getAttribute?.('role') ?? '';
  const level = parseInt(node.getAttribute?.('aria-level') ?? '', 10);
  if (role === 'heading' && level >= 1 && level <= 6) return Math.min(level, 3);

  const style = node.getAttribute?.('style') ?? '';
  const match = style.match(/font-size\s*:\s*([\d.]+)(px|pt|em|rem)/);
  if (match) {
    let px = parseFloat(match[1]);
    if (match[2] === 'pt')  px *= 1.333;
    if (match[2] === 'em' || match[2] === 'rem') px *= 16;
    if (px >= 22) return 1;
    if (px >= 17) return 2;
    if (px >= 14) return 3;
  }
  return 0;
}

function htmlToMarkdown(html) {
  const wrap = document.createElement('div');
  wrap.innerHTML = html;
  const root = wrap.querySelector('body') ?? wrap;

  const lines = [];

  function walk(node) {
    if (node.nodeType === 3) {
      const t = node.textContent.replace(/\s+/g, ' ');
      if (t.trim()) lines.push({ kind: 'inline', text: t });
      return;
    }
    if (node.nodeType !== 1) return;

    const tag = node.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'head') return;
    if (tag === 'br') { lines.push({ kind: 'br' }); return; }

    // Headings
    const hLevel = resolveHeadingLevel(node);
    if (hLevel > 0) {
      const text = node.textContent.replace(/\s+/g, ' ').trim();
      if (text) lines.push({ kind: 'block', text: `${'#'.repeat(hLevel)} ${text}` });
      return;
    }

    // List items — preserve bullet or number prefix
    if (tag === 'li') {
      // Collect only direct (non-list) text so nested <ul>/<ol> are handled separately
      let directText = '';
      node.childNodes.forEach(child => {
        const ct = child.tagName?.toLowerCase() ?? '';
        if (ct !== 'ul' && ct !== 'ol') {
          directText += child.textContent ?? '';
        }
      });
      directText = directText.replace(/\s+/g, ' ').trim();

      if (directText) {
        const parentTag = node.parentElement?.tagName?.toLowerCase() ?? '';
        if (parentTag === 'ol') {
          const siblings = Array.from(node.parentElement.children)
            .filter(c => c.tagName?.toLowerCase() === 'li');
          const num = siblings.indexOf(node) + 1;
          lines.push({ kind: 'block', text: `${num}. ${directText}` });
        } else {
          lines.push({ kind: 'block', text: `- ${directText}` });
        }
      }
      // Recurse into any nested lists (flattened, one level down)
      node.childNodes.forEach(child => {
        const ct = child.tagName?.toLowerCase() ?? '';
        if (ct === 'ul' || ct === 'ol') {
          child.childNodes.forEach(walk);
        }
      });
      return;
    }

    // dt / dd (definition list items) → plain block
    if (tag === 'dt' || tag === 'dd') {
      const text = node.textContent.replace(/\s+/g, ' ').trim();
      if (text) lines.push({ kind: 'block', text });
      return;
    }

    // Generic block containers
    const isBlock = ['p','div','section','article','blockquote',
                     'ul','ol','dl','table','tr','td','th',
                     'header','footer','nav','main','aside'].includes(tag);
    if (isBlock) {
      lines.push({ kind: 'block-start' });
      node.childNodes.forEach(walk);
      lines.push({ kind: 'block-end' });
      return;
    }

    // Inline (strong, em, span, a, code, …)
    node.childNodes.forEach(walk);
  }

  root.childNodes.forEach(walk);

  // Render lines[] → string
  let out     = '';
  let pending = '';

  const flushInline = () => {
    const t = pending.trim();
    if (t) out += t + '\n';
    pending = '';
  };

  for (const item of lines) {
    if (item.kind === 'inline')      pending += item.text;
    else if (item.kind === 'br')     flushInline();
    else if (item.kind === 'block')  { flushInline(); out += item.text + '\n'; }
    else if (item.kind === 'block-start') { /* nothing */ }
    else if (item.kind === 'block-end')   { flushInline(); out += '\n'; }
  }
  flushInline();

  return out.replace(/\n{3,}/g, '\n\n').trim();
}

// ─── Paste: plain text normalisation ─────────────────────────────────────────
// Converts common Unicode bullet characters to markdown `- ` so they render
// correctly even when HTML is not available on the clipboard.
function normalisePlainText(text) {
  return text
    .replace(/^[ \t]*[•·●▪▸►‣⁃◦]\s*/gm, '- ')   // Unicode bullets → -
    .replace(/^[ \t]*[–—]\s+/gm, '- ');  // em/en-dash list items → -
}

// ─── Toolbar helpers ──────────────────────────────────────────────────────────
function toggleLinePrefix(ta, prefix) {
  const { selectionStart: s, value } = ta;
  const lineStart = value.lastIndexOf('\n', s - 1) + 1;
  const lineEnd   = value.indexOf('\n', s);
  const end       = lineEnd === -1 ? value.length : lineEnd;
  const line      = value.slice(lineStart, end);
  // Strip any existing list/heading prefix (including numbered lists like "1. ", checklists)
  const stripped  = line.replace(/^(#{1,3} |- \[([ x])\] |- |\* |\d+\. )/, '');
  const already   = line.startsWith(prefix);
  const newLine   = already ? stripped : prefix + stripped;
  const diff      = newLine.length - line.length;
  return {
    newVal:   value.slice(0, lineStart) + newLine + value.slice(end),
    newCaret: Math.max(lineStart, s + diff),
  };
}

function toggleWrap(ta, marker) {
  const { selectionStart: s, selectionEnd: e, value } = ta;
  const sel  = value.slice(s, e) || 'text';
  const pre  = value.slice(0, s);
  const post = value.slice(e);
  if (pre.endsWith(marker) && post.startsWith(marker)) {
    return {
      newVal:   value.slice(0, s - marker.length) + sel + value.slice(e + marker.length),
      selStart: s - marker.length, selEnd: e - marker.length,
    };
  }
  return {
    newVal:   pre + marker + sel + marker + post,
    selStart: s + marker.length, selEnd: e + marker.length,
  };
}

function insertBlock(ta, block) {
  const { selectionStart: s, selectionEnd: e, value } = ta;
  const before = value.slice(0, s);
  const after  = value.slice(e);
  // Ensure blank line before block if needed
  const prefix = before.length > 0 && !before.endsWith('\n') ? '\n' : '';
  const suffix = after.length > 0 && !after.startsWith('\n') ? '\n' : '';
  const newVal = before + prefix + block + suffix + after;
  const cursor = (before + prefix + block).length;
  return { newVal, cursor };
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function RichNoteEditor({
  value, onChange, rows = 6, placeholder, autoFocus, className,
}) {
  const ref = useRef(null);
  const [showPreview, setShowPreview] = useState(false);

  const wordCount = value ? value.trim().split(/\s+/).filter(Boolean).length : 0;
  const charCount = value ? value.length : 0;

  const applyPrefix = (prefix) => {
    const ta = ref.current;
    if (!ta) return;
    const { newVal, newCaret } = toggleLinePrefix(ta, prefix);
    onChange({ target: { value: newVal } });
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(newCaret, newCaret); });
  };

  const applyWrap = (marker) => {
    const ta = ref.current;
    if (!ta) return;
    const { newVal, selStart, selEnd } = toggleWrap(ta, marker);
    onChange({ target: { value: newVal } });
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(selStart, selEnd); });
  };

  const insertBlockAtCursor = (block) => {
    const ta = ref.current;
    if (!ta) return;
    const { newVal, cursor } = insertBlock(ta, block);
    onChange({ target: { value: newVal } });
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(cursor, cursor); });
  };

  const insertLink = () => {
    const ta = ref.current;
    if (!ta) return;
    const { selectionStart: s, selectionEnd: e, value: v } = ta;
    const selected = v.slice(s, e) || 'link text';
    const linkMd = `[${selected}](url)`;
    const newVal = v.slice(0, s) + linkMd + v.slice(e);
    onChange({ target: { value: newVal } });
    // Select "url" for easy replacement
    const urlStart = s + selected.length + 3;
    const urlEnd = urlStart + 3;
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(urlStart, urlEnd); });
  };

  // Enter key: auto-continue bullet, numbered list, or checklist; double-Enter ends list
  const handleKeyDown = useCallback((e) => {
    const ta = ref.current;
    if (!ta) return;

    // Keyboard shortcuts
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey) {
      switch (e.key.toLowerCase()) {
        case 'b': e.preventDefault(); applyWrap('**'); return;
        case 'i': e.preventDefault(); applyWrap('_'); return;
        case 'e': e.preventDefault(); applyWrap('`'); return;
        default: break;
      }
    }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey) {
      switch (e.key.toLowerCase()) {
        case 'x': e.preventDefault(); applyWrap('~~'); return;
        case 'h': e.preventDefault(); applyWrap('=='); return;
        default: break;
      }
    }

    // Tab indentation for list items
    if (e.key === 'Tab') {
      e.preventDefault();
      const { selectionStart: s, value: v } = ta;
      const lineStart = v.lastIndexOf('\n', s - 1) + 1;
      const lineEnd   = v.indexOf('\n', s);
      const end       = lineEnd === -1 ? v.length : lineEnd;
      const line      = v.slice(lineStart, end);

      if (/^(\s*)([-*]|\d+\.|- \[([ x])\]) /.test(line)) {
        let newLine, diff;
        if (e.shiftKey) {
          // Outdent
          if (line.startsWith('  ')) {
            newLine = line.slice(2);
            diff = -2;
          } else {
            return;
          }
        } else {
          // Indent
          newLine = '  ' + line;
          diff = 2;
        }
        const newVal = v.slice(0, lineStart) + newLine + v.slice(end);
        onChange({ target: { value: newVal } });
        requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(s + diff, s + diff); });
        return;
      }

      // Regular tab — insert 2 spaces
      const newVal = v.slice(0, s) + '  ' + v.slice(s);
      onChange({ target: { value: newVal } });
      requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(s + 2, s + 2); });
      return;
    }

    if (e.key !== 'Enter') return;

    const { selectionStart: s, selectionEnd: e2, value: v } = ta;
    if (s !== e2) return; // has selection — let default handle it

    const lineStart  = v.lastIndexOf('\n', s - 1) + 1;
    const lineText   = v.slice(lineStart, s);

    // Checklist continuation
    const checkMatch = lineText.match(/^(\s*)- \[([ x])\] (.*)$/);
    if (checkMatch) {
      e.preventDefault();
      const [, indent, , content] = checkMatch;
      if (!content.trim()) {
        // Empty checklist item — end the list
        const newVal = v.slice(0, lineStart) + '\n' + v.slice(s);
        onChange({ target: { value: newVal } });
        requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(lineStart + 1, lineStart + 1); });
      } else {
        const insert = `\n${indent}- [ ] `;
        const newVal = v.slice(0, s) + insert + v.slice(s);
        onChange({ target: { value: newVal } });
        const cursor = s + insert.length;
        requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(cursor, cursor); });
      }
      return;
    }

    const bulletMatch   = lineText.match(/^(\s*)(- |\* )(.*)$/);
    const orderedMatch  = lineText.match(/^(\s*)(\d+)\. (.*)$/);

    if (!bulletMatch && !orderedMatch) return;

    e.preventDefault();

    const content = bulletMatch ? bulletMatch[3] : orderedMatch[3];
    const indent  = bulletMatch ? bulletMatch[1] : orderedMatch[1];

    if (!content.trim()) {
      // Empty list item — end the list (remove prefix and just newline)
      const newVal = v.slice(0, lineStart) + '\n' + v.slice(s);
      onChange({ target: { value: newVal } });
      requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(lineStart + 1, lineStart + 1); });
      return;
    }

    // Continue the list
    let insert;
    if (bulletMatch) {
      insert = `\n${indent}- `;
    } else {
      const nextNum = parseInt(orderedMatch[2], 10) + 1;
      insert = `\n${indent}${nextNum}. `;
    }

    const newVal = v.slice(0, s) + insert + v.slice(s);
    onChange({ target: { value: newVal } });
    const cursor = s + insert.length;
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(cursor, cursor); });
  }, [value, onChange]);

  // Paste: convert rich HTML clipboard to markdown; normalise plain-text bullets
  const handlePaste = (e) => {
    const html  = e.clipboardData?.getData('text/html') ?? '';
    const plain = e.clipboardData?.getData('text/plain') ?? '';

    let text = '';

    if (html.trim()) {
      e.preventDefault();
      const converted = htmlToMarkdown(html);
      text = converted || normalisePlainText(plain);
    } else if (plain) {
      const normalised = normalisePlainText(plain);
      if (normalised !== plain) {
        // Only intercept if we changed something; otherwise let browser paste
        e.preventDefault();
        text = normalised;
      }
    }

    if (!text) return;

    const ta = ref.current;
    if (!ta) return;
    const { selectionStart: s, selectionEnd: e2, value: v } = ta;
    const newVal = v.slice(0, s) + text + v.slice(e2);
    onChange({ target: { value: newVal } });
    const cursor = s + text.length;
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(cursor, cursor); });
  };

  // Toolbar definition — grouped by section
  const tools = [
    { label: 'H1', title: 'Heading 1',      fn: () => applyPrefix('# ')   },
    { label: 'H2', title: 'Heading 2',      fn: () => applyPrefix('## ')  },
    { label: 'H3', title: 'Sub-heading',    fn: () => applyPrefix('### ') },
    null,
    { Icon: List,        title: 'Bullet list',   fn: () => applyPrefix('- ')  },
    { Icon: ListOrdered, title: 'Numbered list',  fn: () => applyPrefix('1. ') },
    { Icon: CheckSquare, title: 'Checklist',      fn: () => applyPrefix('- [ ] ') },
    null,
    { Icon: Bold,          title: 'Bold (Ctrl+B)',          fn: () => applyWrap('**') },
    { Icon: Italic,        title: 'Italic (Ctrl+I)',        fn: () => applyWrap('_')  },
    { Icon: Strikethrough, title: 'Strikethrough (Ctrl+Shift+X)', fn: () => applyWrap('~~') },
    { Icon: Code,          title: 'Inline Code (Ctrl+E)',   fn: () => applyWrap('`')  },
    { Icon: Highlighter,   title: 'Highlight (Ctrl+Shift+H)', fn: () => applyWrap('==') },
    null,
    { Icon: Quote,    title: 'Blockquote',    fn: () => applyPrefix('> ')  },
    { Icon: Minus,    title: 'Horizontal Rule', fn: () => insertBlockAtCursor('---\n') },
    { Icon: LinkIcon, title: 'Insert Link',   fn: insertLink },
    { label: '</>',   title: 'Code Block',    fn: () => insertBlockAtCursor('```\n\n```\n') },
  ];

  return (
    <div className="flex flex-col gap-1.5">
      {/* Toolbar */}
      <div className="flex items-center flex-wrap gap-0.5 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1.5">
        {tools.map((tool, i) =>
          tool === null ? (
            <div key={i} className="w-px h-4 bg-slate-200 mx-0.5" />
          ) : (
            <button
              key={i}
              type="button"
              title={tool.title}
              onMouseDown={e => { e.preventDefault(); tool.fn(); }}
              className="w-7 h-7 flex items-center justify-center text-xs font-bold text-slate-500 hover:bg-white hover:text-indigo-600 hover:shadow-sm rounded-lg transition select-none"
            >
              {tool.Icon ? <tool.Icon className="w-3.5 h-3.5" /> : tool.label}
            </button>
          )
        )}
        {/* Preview toggle */}
        <div className="w-px h-4 bg-slate-200 mx-0.5" />
        <button
          type="button"
          title={showPreview ? 'Hide Preview' : 'Show Preview'}
          onMouseDown={e => { e.preventDefault(); setShowPreview(p => !p); }}
          className={`w-7 h-7 flex items-center justify-center text-xs font-bold rounded-lg transition select-none ${
            showPreview
              ? 'bg-indigo-100 text-indigo-600 shadow-sm'
              : 'text-slate-500 hover:bg-white hover:text-indigo-600 hover:shadow-sm'
          }`}
        >
          {showPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Editor / Preview area */}
      {showPreview ? (
        <div className="note-preview-pane animate-fade-up">
          {value?.trim() ? (
            <NoteContent text={value} />
          ) : (
            <p className="text-sm text-slate-300 italic">Nothing to preview yet…</p>
          )}
        </div>
      ) : (
        <textarea
          ref={ref}
          value={value}
          onChange={onChange}
          onPaste={handlePaste}
          onKeyDown={handleKeyDown}
          rows={rows}
          placeholder={placeholder}
          autoFocus={autoFocus}
          className={`block w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-700 font-mono leading-relaxed focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 outline-none transition resize-none ${className || ''}`}
        />
      )}

      {/* Character & Word Count */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-3 text-[10px] text-slate-300 font-medium">
          <span>{charCount} char{charCount !== 1 ? 's' : ''}</span>
          <span>·</span>
          <span>{wordCount} word{wordCount !== 1 ? 's' : ''}</span>
        </div>
        <span className="text-[9px] text-slate-300 font-mono hidden sm:block">
          Ctrl+B Bold · Ctrl+I Italic · Ctrl+E Code
        </span>
      </div>
    </div>
  );
}
