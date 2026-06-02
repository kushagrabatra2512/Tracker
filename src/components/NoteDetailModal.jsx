import { useEffect, useState } from 'react';
import { X, Calendar, Copy, Edit2, Lightbulb, AlertCircle, StickyNote, Download, Clock } from 'lucide-react';
import NoteContent from './NoteContent';
import { downloadNotePDF } from '../lib/noteExport';
import { useToast } from '../context/ToastContext';

const CATEGORY_CONFIG = {
  Learning: {
    headerBg: 'bg-emerald-50/60 border-emerald-100',
    badge: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    icon: <Lightbulb className="w-3.5 h-3.5" />,
    label: 'Key Learning',
  },
  Error: {
    headerBg: 'bg-rose-50/60 border-rose-100',
    badge: 'text-rose-700 bg-rose-50 border-rose-200',
    icon: <AlertCircle className="w-3.5 h-3.5" />,
    label: 'Error Resolved',
  },
  Remark: {
    headerBg: 'bg-indigo-50/60 border-indigo-100',
    badge: 'text-indigo-700 bg-indigo-50 border-indigo-200',
    icon: <StickyNote className="w-3.5 h-3.5" />,
    label: 'General Remark',
  },
};

export default function NoteDetailModal({ isOpen, entry, onClose, onEdit, onCopy }) {
  const { addToast } = useToast();
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);

  if (!isOpen || !entry) return null;

  const cat        = CATEGORY_CONFIG[entry.journal_category] || CATEGORY_CONFIG.Remark;
  const hasWorkDone = entry.work_done && entry.work_done.trim() !== '';
  const hasRemarks  = entry.remarks  && entry.remarks.trim()  !== '';

  // Word count
  const wordCount   = hasRemarks
    ? entry.remarks.trim().split(/\s+/).filter(Boolean).length
    : 0;

  // Reading time estimate (avg 200 words/min for technical content)
  const readingTimeMin = Math.max(1, Math.ceil(wordCount / 200));

  // Character count
  const charCount = hasRemarks ? entry.remarks.length : 0;

  const handleDownload = async () => {
    setDownloading(true);
    await downloadNotePDF(entry, addToast);
    setDownloading(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-zoom-in flex flex-col max-h-[88vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className={`px-6 py-5 border-b ${cat.headerBg} flex items-start justify-between gap-4 shrink-0`}>
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-lg border ${cat.badge}`}>
              {cat.icon}
              {cat.label}
            </span>
            <span className="inline-flex px-2.5 py-1 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-lg truncate max-w-[180px]">
              {entry.process_name}
            </span>
            <span className="flex items-center gap-1 text-xs text-slate-400 font-medium shrink-0">
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              {new Date(entry.date).toLocaleDateString(undefined, { dateStyle: 'long' })}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-white/80 text-slate-400 hover:text-slate-700 rounded-xl transition shrink-0"
            title="Close (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {hasWorkDone && (
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Activity Context</p>
              <p className="text-sm text-slate-600 bg-slate-50 rounded-xl px-4 py-3 border border-slate-100 leading-relaxed italic">
                &ldquo;{entry.work_done}&rdquo;
              </p>
            </div>
          )}

          {hasWorkDone && hasRemarks && <div className="border-t border-slate-100" />}

          {hasRemarks && (
            <div>
              <div className="flex items-baseline justify-between mb-3">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Learning Notes</p>
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1 text-[10px] text-slate-300 font-medium">
                    <Clock className="w-3 h-3" />
                    {readingTimeMin} min read
                  </span>
                  <span className="text-[10px] text-slate-300 font-medium">{wordCount} word{wordCount !== 1 ? 's' : ''}</span>
                  <span className="text-[10px] text-slate-200 font-medium">{charCount} chars</span>
                </div>
              </div>
              {/* Rich formatted content */}
              <NoteContent text={entry.remarks} />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 bg-slate-50/80 border-t border-slate-100 shrink-0">
          {/* Left: Copy */}
          <button
            onClick={() => onCopy([entry.work_done, entry.remarks].filter(Boolean).join('\n\n'))}
            className="flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition"
          >
            <Copy className="w-4 h-4" />
            Copy
          </button>

          {/* Right: Download PDF, Edit, Close */}
          <div className="flex gap-2">
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 transition disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              {downloading ? 'Exporting…' : 'Download PDF'}
            </button>
            <button
              onClick={() => { onEdit(entry); onClose(); }}
              className="flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-indigo-600 bg-indigo-50 border border-indigo-100 rounded-xl hover:bg-indigo-100 transition"
            >
              <Edit2 className="w-4 h-4" />
              Edit
            </button>
            <button
              onClick={onClose}
              className="px-3.5 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
