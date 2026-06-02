// Converts inline markdown (**bold** _italic_ ~~strike~~ `code` ==highlight== [link](url)) to HTML for PDF rendering
function inlineToHTML(text) {
  if (!text) return '';
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // Process in order: code first (to avoid inner processing), then bold, italic, strike, highlight, links
  let result = esc(text);

  // Inline code
  result = result.replace(/`([^`\n]+)`/g,
    '<code style="background:#f1f5f9;color:#e11d48;padding:1px 5px;border-radius:4px;font-family:monospace;font-size:0.85em;border:1px solid #e2e8f0">$1</code>');
  // Bold
  result = result.replace(/\*\*([^*\n]+)\*\*/g, '<strong style="font-weight:700">$1</strong>');
  // Italic
  result = result.replace(/_([^_\n]+)_/g, '<em style="font-style:italic">$1</em>');
  // Strikethrough
  result = result.replace(/~~([^~\n]+)~~/g, '<del style="text-decoration:line-through;color:#94a3b8">$1</del>');
  // Highlight
  result = result.replace(/==([^=\n]+)==/g,
    '<mark style="background:linear-gradient(120deg,#fef08a,#fde047);color:#713f12;padding:1px 3px;border-radius:2px">$1</mark>');
  // Links
  result = result.replace(/\[([^\]]+)\]\(([^)]+)\)/g,
    '<a href="$2" style="color:#4f46e5;text-decoration:underline;text-underline-offset:2px" target="_blank" rel="noopener noreferrer">$1</a>');

  return result;
}

// Converts the full note markdown text to an HTML string for injection into PDF container
function markdownToHTML(text) {
  if (!text) return '';
  const lines  = text.split('\n');
  let html     = '';
  let inUList  = false;
  let inOList  = false;
  let inCheck  = false;
  let inCode   = false;
  let codeLines = [];

  const closeUList = () => { if (inUList) { html += '</ul>'; inUList = false; } };
  const closeOList = () => { if (inOList) { html += '</ol>'; inOList = false; } };
  const closeCheck = () => { if (inCheck) { html += '</div>'; inCheck = false; } };
  const closeLists = () => { closeUList(); closeOList(); closeCheck(); };

  lines.forEach(line => {
    // Code block fences
    if (/^```/.test(line)) {
      if (!inCode) {
        closeLists();
        inCode = true;
        codeLines = [];
      } else {
        // End code block
        const codeContent = codeLines.join('\n')
          .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        html += `<pre style="background:#1e293b;color:#e2e8f0;border-radius:10px;padding:14px 18px;margin:10px 0;font-family:monospace;font-size:12px;line-height:1.7;border:1px solid #334155;white-space:pre-wrap;word-break:break-word"><code>${codeContent}</code></pre>`;
        inCode = false;
      }
      return;
    }

    if (inCode) {
      codeLines.push(line);
      return;
    }

    // Headings
    if (line.startsWith('# ')) {
      closeLists();
      html += `<h1 style="font-size:20px;font-weight:800;color:#0f172a;margin:18px 0 6px;line-height:1.2">${inlineToHTML(line.slice(2))}</h1>`;
    } else if (line.startsWith('## ')) {
      closeLists();
      html += `<h2 style="font-size:15px;font-weight:700;color:#1e293b;margin:14px 0 4px;line-height:1.3">${inlineToHTML(line.slice(3))}</h2>`;
    } else if (line.startsWith('### ')) {
      closeLists();
      html += `<h3 style="font-size:13px;font-weight:700;color:#334155;margin:10px 0 3px;line-height:1.4">${inlineToHTML(line.slice(4))}</h3>`;
    }
    // Checklist items
    else if (/^- \[([ x])\] /.test(line)) {
      closeUList(); closeOList();
      if (!inCheck) { html += '<div style="margin:8px 0">'; inCheck = true; }
      const checked = line[3] === 'x';
      const content = line.slice(6);
      const boxStyle = checked
        ? 'width:14px;height:14px;border-radius:3px;background:#6366f1;border:2px solid #6366f1;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;margin-top:2px'
        : 'width:14px;height:14px;border-radius:3px;border:2px solid #cbd5e1;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;margin-top:2px';
      const checkmark = checked ? '<span style="color:white;font-size:9px;font-weight:bold">✓</span>' : '';
      const textStyle = checked
        ? 'font-size:13px;color:#94a3b8;text-decoration:line-through;line-height:1.7'
        : 'font-size:13px;color:#334155;line-height:1.7';
      html += `<div style="display:flex;align-items:flex-start;gap:8px;margin:4px 0">
        <span style="${boxStyle}">${checkmark}</span>
        <span style="${textStyle}">${inlineToHTML(content)}</span>
      </div>`;
    }
    // Bullet list
    else if (/^[-*] /.test(line)) {
      closeOList(); closeCheck();
      if (!inUList) { html += '<ul style="list-style:none;padding:0;margin:8px 0">'; inUList = true; }
      html += `<li style="display:flex;align-items:flex-start;gap:8px;margin:4px 0;font-size:13px;color:#334155;line-height:1.7">
        <span style="width:6px;height:6px;border-radius:50%;background:#6366f1;flex-shrink:0;margin-top:7px;display:block"></span>
        <span>${inlineToHTML(line.slice(2))}</span>
      </li>`;
    }
    // Ordered list
    else if (/^\d+\. /.test(line)) {
      closeUList(); closeCheck();
      if (!inOList) { html += '<ol style="list-style:none;padding:0;margin:8px 0">'; inOList = true; }
      const num = line.match(/^(\d+)\./)[1];
      html += `<li style="display:flex;align-items:flex-start;gap:8px;margin:4px 0;font-size:13px;color:#334155;line-height:1.7">
        <span style="min-width:18px;text-align:right;font-weight:700;color:#6366f1;font-size:12px;flex-shrink:0;margin-top:2px">${num}.</span>
        <span>${inlineToHTML(line.replace(/^\d+\. /, ''))}</span>
      </li>`;
    }
    // Blockquote
    else if (/^> /.test(line)) {
      closeLists();
      html += `<blockquote style="border-left:3px solid #6366f1;background:#eef2ff;padding:8px 14px;margin:10px 0;border-radius:0 8px 8px 0;color:#3730a3;font-size:13px;line-height:1.7">${inlineToHTML(line.slice(2))}</blockquote>`;
    }
    // Horizontal rule
    else if (/^---+$/.test(line.trim())) {
      closeLists();
      html += '<hr style="border:none;height:1px;background:linear-gradient(90deg,transparent,#cbd5e1 30%,#cbd5e1 70%,transparent);margin:14px 0">';
    }
    // Empty line
    else if (line.trim() === '') {
      closeLists();
      html += '<div style="height:6px"></div>';
    }
    // Regular paragraph
    else {
      closeLists();
      html += `<p style="font-size:13px;color:#334155;line-height:1.75;margin:3px 0">${inlineToHTML(line)}</p>`;
    }
  });

  // Flush open code block
  if (inCode) {
    const codeContent = codeLines.join('\n')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    html += `<pre style="background:#1e293b;color:#e2e8f0;border-radius:10px;padding:14px 18px;margin:10px 0;font-family:monospace;font-size:12px;line-height:1.7;border:1px solid #334155;white-space:pre-wrap;word-break:break-word"><code>${codeContent}</code></pre>`;
  }

  closeLists();
  return html;
}

// Downloads a single note as a formatted PDF
export async function downloadNotePDF(entry, addToast) {
  const toastFn = addToast || (() => {});
  try {
    const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
      import('jspdf'),
      import('html2canvas'),
    ]);

    const catMeta = {
      Learning: { bg: '#ecfdf5', border: '#10b981', color: '#065f46', label: 'Key Learning',    bar: '#10b981' },
      Error:    { bg: '#fff1f2', border: '#ef4444', color: '#991b1b', label: 'Error Resolved',  bar: '#ef4444' },
      Remark:   { bg: '#eef2ff', border: '#6366f1', color: '#3730a3', label: 'General Remark',  bar: '#6366f1' },
    };
    const cat  = catMeta[entry.journal_category] || catMeta.Remark;
    const date = entry.date
      ? new Date(entry.date + 'T00:00:00').toLocaleDateString(undefined, { dateStyle: 'long' })
      : '';

    // Build hidden HTML container
    const wrap = document.createElement('div');
    wrap.style.cssText = [
      'position:fixed', 'top:-9999px', 'left:-9999px',
      'width:760px', 'padding:40px 48px 48px',
      'background:#ffffff', 'font-family:Inter,system-ui,sans-serif',
      'color:#1e293b', 'box-sizing:border-box',
    ].join(';');

    wrap.innerHTML = `
      <!-- Category header strip -->
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:20px;padding-bottom:16px;border-bottom:2px solid ${cat.border}20">
        <span style="display:inline-flex;align-items:center;padding:4px 12px;border-radius:8px;font-size:11px;font-weight:700;background:${cat.bg};color:${cat.color};border:1px solid ${cat.border}">
          ${cat.label}
        </span>
        <span style="font-size:12px;font-weight:600;color:#4f46e5">${entry.process_name || ''}</span>
        <span style="font-size:11px;color:#94a3b8;margin-left:auto">${date}</span>
      </div>

      ${entry.work_done ? `
        <div style="margin-bottom:22px">
          <div style="font-size:9px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.1em;margin-bottom:6px">Activity Context</div>
          <p style="font-size:12.5px;color:#475569;background:#f8fafc;padding:10px 14px;border-radius:8px;border:1px solid #e2e8f0;font-style:italic;margin:0;line-height:1.6">&ldquo;${entry.work_done}&rdquo;</p>
        </div>
      ` : ''}

      ${entry.remarks ? `
        <div>
          <div style="font-size:9px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.1em;margin-bottom:10px">Learning Notes</div>
          <div>${markdownToHTML(entry.remarks)}</div>
        </div>
      ` : ''}
    `;

    document.body.appendChild(wrap);

    const canvas = await html2canvas(wrap, {
      scale: 2, useCORS: true, logging: false, backgroundColor: '#ffffff',
    });

    document.body.removeChild(wrap);

    // Build PDF
    const pdf   = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const mg    = 20;
    const hdrH  = 52;

    // Coloured header bar
    const barRGB = (hex) => [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16),
    ];
    const [r, g, b] = barRGB(cat.bar);
    pdf.setFillColor(r, g, b);
    pdf.rect(0, 0, pageW, hdrH, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(13); pdf.setFont('helvetica', 'bold');
    pdf.text('Note Export', mg, 20);
    pdf.setFontSize(8.5); pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(220, 230, 255);
    const meta = [cat.label, entry.process_name, date].filter(Boolean).join('  ·  ');
    pdf.text(meta, mg, 35);
    pdf.setFontSize(7.5);
    pdf.setTextColor(180, 200, 255);
    pdf.text(`Downloaded ${new Date().toLocaleString()}`, mg, 47);

    // Content
    const imgW   = canvas.width;
    const imgH   = canvas.height;
    const cntW   = pageW - mg * 2;
    const scale  = cntW / imgW;
    const firstH = pageH - hdrH - 10 - mg;
    const restH  = pageH - mg * 2;

    let srcY = 0, first = true;
    while (srcY < imgH) {
      const avail  = Math.round((first ? firstH : restH) / scale);
      const sliceH = Math.min(avail, imgH - srcY);
      const tmp    = document.createElement('canvas');
      tmp.width = imgW; tmp.height = sliceH;
      const ctx = tmp.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, imgW, sliceH);
      ctx.drawImage(canvas, 0, srcY, imgW, sliceH, 0, 0, imgW, sliceH);
      pdf.addImage(tmp.toDataURL('image/png'), 'PNG', mg, first ? hdrH + 10 : mg, cntW, sliceH * scale);
      srcY += sliceH; first = false;
      if (srcY < imgH) pdf.addPage();
    }

    const safe = (entry.process_name || 'note').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    pdf.save(`note-${safe}-${entry.date || 'export'}.pdf`);
    toastFn('Note downloaded as PDF!', 'success');
  } catch (err) {
    console.error('Note PDF export failed:', err);
    toastFn('PDF export failed. Please try again.', 'error');
  }
}
