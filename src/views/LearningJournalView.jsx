import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../supabaseClient';
import { useToast } from '../context/ToastContext';
import {
  Search,
  Calendar,
  Edit2,
  Trash2,
  X,
  Check,
  ArrowUpDown,
  RefreshCw,
  StickyNote,
  Copy,
  Lightbulb,
  AlertCircle,
  Plus,
  BookOpen,
  Maximize2,
  ChevronRight,
  Download
} from 'lucide-react';
import ConfirmationModal from '../components/ConfirmationModal';
import NoteDetailModal from '../components/NoteDetailModal';
import NoteContent from '../components/NoteContent';
import RichNoteEditor from '../components/RichNoteEditor';
import CustomSelect from '../components/CustomSelect';
import DatePicker from '../components/DatePicker';
import { downloadNotePDF } from '../lib/noteExport';

const isMeaningless = (val) =>
  !val || !val.trim() || /^(na|n\/a|none|-)$/i.test(val.trim());

const hasMeaningfulContent = (entry) =>
  !isMeaningless(entry.remarks);

export default function LearningJournalView() {
  const [entries, setEntries] = useState([]);
  const [processes, setProcesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const { addToast } = useToast();

  // Quick Add Note States
  const [isAddingNote, setIsAddingNote] = useState(false);
  const [noteWorkDone, setNoteWorkDone] = useState('');
  const [noteRemarks, setNoteRemarks] = useState('');
  const [noteCategory, setNoteCategory] = useState('Learning');
  const [noteProcessId, setNoteProcessId] = useState('');
  const [noteDate, setNoteDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [noteLoading, setNoteLoading] = useState(false);

  // Filter and Search States
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProcess, setSelectedProcess] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all'); // 'all', 'Learning', 'Error', 'Remark'
  const [sortOrder, setSortOrder] = useState('desc'); // 'asc' or 'desc'

  const highlightText = (text, highlight) => {
    if (!text) return '';
    if (!highlight.trim()) return text;
    const parts = text.split(new RegExp(`(${highlight.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')})`, 'gi'));
    return (
      <span>
        {parts.map((part, i) => 
          part.toLowerCase() === highlight.toLowerCase()
            ? <mark key={i} className="bg-amber-100 text-slate-900 rounded-md px-1 font-semibold">{part}</mark>
            : part
        )}
      </span>
    );
  };

  const handleCopyToClipboard = (text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    addToast("Notes copied to clipboard!", "success");
  };

  // Edit Inline State
  const [editingEntryId, setEditingEntryId] = useState(null);
  const [editingRemarks, setEditingRemarks] = useState('');
  const [editLoading, setEditLoading] = useState(false);

  // Delete State
  const [deletingEntry, setDeletingEntry] = useState(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  // Modal State
  const [expandedNote, setExpandedNote] = useState(null);

  // Per-card download loading
  const [downloadingId, setDownloadingId] = useState(null);

  const NOTE_PREVIEW_LIMIT = 180;

  const handleDownloadNote = async (entry) => {
    setDownloadingId(entry.id);
    await downloadNotePDF(entry, addToast);
    setDownloadingId(null);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch user processes
      const { data: procData } = await supabase
        .from('processes')
        .select('*')
        .order('process_name', { ascending: true });
        
      setProcesses(procData || []);
      if (procData && procData.length > 0) {
        setNoteProcessId(prev => prev || procData[0].id);
      }

      // Fetch journal entries: those with non-empty remarks OR explicitly categorised notes
      const { data: taskData, error } = await supabase
        .from('task_entries')
        .select(`
          *,
          processes (
            process_name
          )
        `)
        .or('remarks.not.is.null,journal_category.not.is.null')
        .order('date', { ascending: false });

      if (error) throw error;

      const formatted = (taskData || [])
        .filter(t => hasMeaningfulContent(t))
        .map(t => ({
          ...t,
          process_name: t.processes?.process_name || 'Deleted Process'
        }));
      setEntries(formatted);
    } catch (err) {
      console.error("Error loading journal logs:", err);
      addToast(err.message || "Failed to load notes", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  const handleSaveQuickNote = async (e) => {
    e.preventDefault();
    if (!noteRemarks.trim() && !noteWorkDone.trim()) {
      addToast("Please enter a work description or learning note", "warning");
      return;
    }
    if (!noteProcessId) {
      addToast("Please select a process context", "warning");
      return;
    }

    setNoteLoading(true);
    const payload = {
      date: noteDate,
      process_id: noteProcessId,
      work_done: noteWorkDone.trim() || null,
      time_spent: 0,
      output_count: 0,
      remarks: noteRemarks.trim() || null,
      journal_category: noteCategory,
      start_time: null,
      end_time: null
    };

    try {
      const { error } = await supabase
        .from('task_entries')
        .insert(payload);

      if (error) throw error;
      addToast("Note saved!", "success");
      setNoteWorkDone('');
      setNoteRemarks('');
      setIsAddingNote(false);
      fetchData();
    } catch (err) {
      console.error("Quick note save error:", err);
      addToast(err.message || "Failed to save note", "error");
    } finally {
      setNoteLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        fetchData();
      }
    });
    return () => {
      active = false;
    };
  }, [fetchData]);

  const handleEditStart = (entry) => {
    setEditingEntryId(entry.id);
    setEditingRemarks(entry.remarks || '');
  };

  const handleEditSave = async (entryId) => {
    if (!editingRemarks.trim()) {
      addToast("Note content cannot be blank. Use delete to remove the note.", "warning");
      return;
    }

    setEditLoading(true);
    try {
      const { error } = await supabase
        .from('task_entries')
        .update({ remarks: editingRemarks.trim() })
        .eq('id', entryId);

      if (error) throw error;
      addToast("Note updated", "success");
      setEditingEntryId(null);
      fetchData();
    } catch (err) {
      addToast(err.message || "Failed to update note", "error");
    } finally {
      setEditLoading(false);
    }
  };

  const handleDeleteTrigger = (entry) => {
    setDeletingEntry(entry);
    setIsDeleteOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deletingEntry) return;

    try {
      // Prompt option: we clear the remarks of this entry so it disappears from the journal,
      // but we do NOT delete the entire task entry (which holds hours/work logs).
      // This is a much better experience because the user just wants to clear the journal note,
      // without destroying their logged work metrics!
      const { error } = await supabase
        .from('task_entries')
        .update({ remarks: null })
        .eq('id', deletingEntry.id);

      if (error) throw error;

      addToast("Note removed", "success");
      setIsDeleteOpen(false);
      setDeletingEntry(null);
      fetchData();
    } catch (err) {
      addToast(err.message || "Failed to clear note", "error");
    }
  };

  // Process, Search, & Category Filters
  const filteredEntries = entries
    .filter(e => hasMeaningfulContent(e))
    .filter(e => {
      const matchesSearch =
        (e.remarks && e.remarks.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (e.work_done && e.work_done.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesProcess = !selectedProcess || e.process_id === selectedProcess;

      const matchesCategory = selectedCategory === 'all' || 
        (selectedCategory === 'Remark' && (!e.journal_category || e.journal_category === 'Remark')) ||
        (e.journal_category === selectedCategory);

      return matchesSearch && matchesProcess && matchesCategory;
    })
    .sort((a, b) => {
      const dateA = new Date(a.date);
      const dateB = new Date(b.date);
      return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
    });

  return (
    <div className="flex-1 p-6 lg:p-10 bg-slate-50 min-h-screen">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h2 className="text-2xl lg:text-3xl font-extrabold text-slate-800 tracking-tight">Notes</h2>
          <p className="text-sm text-slate-500 mt-1">Capture key learnings, errors resolved, and general work remarks.</p>
        </div>
        <div className="flex items-center gap-2 self-start">
          <button
            onClick={() => setIsAddingNote(!isAddingNote)}
            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm rounded-xl shadow-lg shadow-indigo-100 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Note</span>
          </button>
          <button
            onClick={fetchData}
            className="p-2.5 bg-white border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 transition shadow-sm"
            title="Refresh notes"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Quick Add Note Card */}
      {isAddingNote && (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 mb-6 shadow-md shadow-slate-100/50 animate-slide-in">
          <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <Plus className="w-4 h-4 text-indigo-600" />
              <span>Quick Add Note</span>
            </h3>
            <button 
              onClick={() => setIsAddingNote(false)}
              className="text-slate-400 hover:text-slate-600 p-1 hover:bg-slate-50 rounded-lg transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveQuickNote} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Date */}
              <div>
                <label htmlFor="note_date" className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Date
                </label>
                <DatePicker
                  value={noteDate}
                  onChange={(e) => setNoteDate(e.target.value)}
                />
              </div>

              {/* Process Context */}
              <div>
                <label htmlFor="note_process" className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Process Context
                </label>
                <CustomSelect
                  value={noteProcessId}
                  onChange={(e) => setNoteProcessId(e.target.value)}
                  placeholder="-- Select Process --"
                  options={processes.map(p => ({ value: p.id, label: p.process_name }))}
                />
              </div>

              {/* Note Category */}
              <div>
                <label htmlFor="note_category" className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Note Category
                </label>
                <CustomSelect
                  value={noteCategory}
                  onChange={(e) => setNoteCategory(e.target.value)}
                  options={[
                    { value: 'Learning', label: 'Learning' },
                    { value: 'Error', label: 'Error Resolved' },
                    { value: 'Remark', label: 'General Remark' }
                  ]}
                />
              </div>
            </div>

            {/* Work Description (optional) */}
            <div>
              <label htmlFor="note_work_done" className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Work Description <span className="text-slate-300 font-medium normal-case tracking-normal">(optional)</span>
              </label>
              <textarea
                id="note_work_done"
                placeholder="What were you working on? e.g. 'Processed Month-End Reconciliation Report'"
                rows={2}
                value={noteWorkDone}
                onChange={(e) => setNoteWorkDone(e.target.value)}
                className="block w-full border border-slate-200 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 outline-none text-sm transition text-slate-600 resize-none"
              />
            </div>

            {/* Learning Note (optional) */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Learning Note <span className="text-slate-300 font-medium normal-case tracking-normal">(optional)</span>
              </label>
              <RichNoteEditor
                value={noteRemarks}
                onChange={(e) => setNoteRemarks(e.target.value)}
                rows={4}
                placeholder="What did you learn, discover, or resolve? Use # for headings, - for bullets, **bold**, _italic_"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsAddingNote(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={noteLoading}
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-md transition disabled:opacity-50"
              >
                {noteLoading ? 'Saving...' : 'Save Note'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 mb-6">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-4 py-2.5 text-xs font-bold rounded-xl transition duration-150 border flex items-center gap-1.5 ${
            selectedCategory === 'all'
              ? 'bg-indigo-600 text-white border-indigo-700 shadow-md shadow-indigo-100'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>All Notes</span>
        </button>
        <button
          onClick={() => setSelectedCategory('Learning')}
          className={`px-4 py-2.5 text-xs font-bold rounded-xl transition duration-150 border flex items-center gap-1.5 ${
            selectedCategory === 'Learning'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-md shadow-emerald-100'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Lightbulb className="w-3.5 h-3.5" />
          <span>Key Learnings</span>
        </button>
        <button
          onClick={() => setSelectedCategory('Error')}
          className={`px-4 py-2.5 text-xs font-bold rounded-xl transition duration-150 border flex items-center gap-1.5 ${
            selectedCategory === 'Error'
              ? 'bg-rose-600 text-white border-rose-600 shadow-md shadow-rose-100'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <AlertCircle className="w-3.5 h-3.5" />
          <span>Errors Resolved</span>
        </button>
        <button
          onClick={() => setSelectedCategory('Remark')}
          className={`px-4 py-2.5 text-xs font-bold rounded-xl transition duration-150 border flex items-center gap-1.5 ${
            selectedCategory === 'Remark'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-100'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <StickyNote className="w-3.5 h-3.5" />
          <span>General Remarks</span>
        </button>
      </div>

      {/* Filters bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 mb-6 shadow-sm shadow-slate-100/50">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              placeholder="Search learnings/remarks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:border-indigo-500 transition"
            />
          </div>

          {/* Process Selector */}
          <div className="w-full">
            <CustomSelect
              value={selectedProcess}
              onChange={(e) => setSelectedProcess(e.target.value)}
              placeholder="All Processes"
              options={[
                { value: '', label: 'All Processes' },
                ...processes.map(p => ({ value: p.id, label: p.process_name }))
              ]}
            />
          </div>

          {/* Sorting controls */}
          <button
            onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}
            className="flex items-center justify-between px-4 py-2.5 border border-slate-200 rounded-xl text-sm hover:bg-slate-50 transition text-slate-600 font-semibold"
          >
            <span className="flex items-center gap-2">
              <ArrowUpDown className="w-4 h-4 text-indigo-500" />
              <span>Sort by Date</span>
            </span>
            <span className="text-xs text-slate-400 uppercase font-bold">
              {sortOrder === 'desc' ? 'Newest' : 'Oldest'}
            </span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
          <span className="text-slate-400 font-medium text-sm mt-4">Loading notes...</span>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center max-w-xl mx-auto mt-10">
          <div className="w-12 h-12 bg-slate-50 rounded-xl flex items-center justify-center text-slate-400 mx-auto mb-4 border border-slate-100">
            <StickyNote className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900">No notes found</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-xs mx-auto">
            Log a task entry with remarks under <strong>Task Entries</strong>, or click <strong>Add Note</strong> above to create one.
          </p>
        </div>
      ) : (
        <>
          {/* Result count row */}
          <div className="flex items-center justify-between mb-4">
            <p className="text-xs font-semibold text-slate-400">
              <span className="text-slate-600 font-bold">{filteredEntries.length}</span>
              {' '}note{filteredEntries.length !== 1 ? 's' : ''}
              {selectedCategory === 'Learning' && <span className="text-emerald-600"> · Key Learnings</span>}
              {selectedCategory === 'Error' && <span className="text-rose-600"> · Errors Resolved</span>}
              {selectedCategory === 'Remark' && <span className="text-indigo-600"> · General Remarks</span>}
            </p>
            <p className="text-xs text-slate-400 font-medium">
              {sortOrder === 'desc' ? 'Newest first' : 'Oldest first'}
            </p>
          </div>

          {/* Journal cards grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredEntries.map((entry) => {
              const isEditing = editingEntryId === entry.id;
              const isLong = entry.remarks && entry.remarks.length > NOTE_PREVIEW_LIMIT;
              const hasWorkDone = entry.work_done && entry.work_done.trim() !== '';
              const hasRemarks = entry.remarks && entry.remarks.trim() !== '';
              return (
                <div
                  key={entry.id}
                  className={`bg-white border rounded-3xl shadow-sm shadow-slate-100/50 flex flex-col overflow-hidden hover:shadow-md transition duration-200
                    ${isEditing ? 'min-h-[360px]' : 'h-[360px]'}
                    ${entry.journal_category === 'Learning'
                      ? 'border-emerald-200/80 hover:border-emerald-300'
                      : entry.journal_category === 'Error'
                      ? 'border-rose-200/80 hover:border-rose-300'
                      : 'border-slate-200 hover:border-slate-300'
                    }`}
                >
                  {/* Card Header */}
                  <div className={`px-5 py-3.5 border-b flex items-center justify-between shrink-0 ${
                    entry.journal_category === 'Learning'
                      ? 'bg-emerald-50/30 border-emerald-100/60'
                      : entry.journal_category === 'Error'
                      ? 'bg-rose-50/30 border-rose-100/60'
                      : 'bg-slate-50/60 border-slate-100'
                  }`}>
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0 mr-2">
                      <span className="inline-flex px-2 py-0.5 text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-md truncate max-w-[120px]">
                        {entry.process_name}
                      </span>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md border shrink-0 ${
                        entry.journal_category === 'Learning'
                          ? 'text-emerald-700 bg-emerald-50 border-emerald-100'
                          : entry.journal_category === 'Error'
                          ? 'text-rose-700 bg-rose-50 border-rose-100'
                          : 'text-indigo-700 bg-indigo-50 border-indigo-100'
                      }`}>
                        {entry.journal_category === 'Learning' ? (
                          <><Lightbulb className="w-3 h-3" /><span>Learning</span></>
                        ) : entry.journal_category === 'Error' ? (
                          <><AlertCircle className="w-3 h-3" /><span>Error</span></>
                        ) : (
                          <><StickyNote className="w-3 h-3" /><span>Remark</span></>
                        )}
                      </span>
                      <span className="flex items-center gap-1 text-[10px] text-slate-400 font-medium shrink-0">
                        <Calendar className="w-3 h-3" />
                        {new Date(entry.date).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                      </span>
                    </div>

                    {!isEditing && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          onClick={() => setExpandedNote(entry)}
                          className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-indigo-600 rounded-lg transition"
                          title="View full note"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDownloadNote(entry)}
                          disabled={downloadingId === entry.id}
                          className="p-1.5 hover:bg-emerald-50 text-slate-400 hover:text-emerald-600 rounded-lg transition disabled:opacity-40"
                          title="Download as PDF"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <div className="w-px h-3 bg-slate-200 mx-0.5" />
                        <button
                          onClick={() => handleCopyToClipboard(entry.remarks)}
                          className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-700 rounded-lg transition"
                          title="Copy note"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleEditStart(entry)}
                          className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-700 rounded-lg transition"
                          title="Edit note"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteTrigger(entry)}
                          className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg transition"
                          title="Delete note"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Card Body */}
                  <div className="px-5 pt-4 pb-5 flex-1 overflow-hidden flex flex-col min-h-0">
                    {/* Activity Context — only if work_done has content */}
                    {hasWorkDone && (
                      <div className="shrink-0 mb-3">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Activity Context</p>
                        <p className="text-xs text-slate-500 bg-slate-50 rounded-xl px-3 py-2.5 border border-slate-100 leading-relaxed italic line-clamp-2">
                          &ldquo;{highlightText(entry.work_done, searchQuery)}&rdquo;
                        </p>
                      </div>
                    )}

                    {/* Divider — only when both sections are visible */}
                    {hasWorkDone && (hasRemarks || isEditing) && (
                      <div className="border-t border-slate-100 mb-3 shrink-0" />
                    )}

                    {/* Learning Notes — only if remarks has content (or editing) */}
                    {(hasRemarks || isEditing) && (
                      <div className="flex-1 min-h-0 flex flex-col">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 shrink-0">Learning Notes</p>

                        {isEditing ? (
                          <div className="flex flex-col gap-3 flex-1">
                            <RichNoteEditor
                              value={editingRemarks}
                              onChange={(e) => setEditingRemarks(e.target.value)}
                              rows={4}
                              placeholder="Edit your note… Use # headings, - bullets, **bold**, _italic_"
                              autoFocus
                            />
                            <div className="flex justify-end gap-2 shrink-0">
                              <button
                                onClick={() => setEditingEntryId(null)}
                                className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg transition"
                                title="Cancel"
                              >
                                <X className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleEditSave(entry.id)}
                                disabled={editLoading}
                                className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition shadow-md disabled:opacity-50"
                                title="Save changes"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex-1 min-h-0 flex flex-col">
                            {/* Truncated rich preview with fade */}
                            <div className="relative overflow-hidden" style={{ maxHeight: '5.5rem' }}>
                              <NoteContent text={entry.remarks} />
                              {isLong && (
                                <div className="absolute bottom-0 inset-x-0 h-7 bg-gradient-to-t from-white to-transparent pointer-events-none" />
                              )}
                            </div>
                            {isLong && (
                              <button
                                onClick={() => setExpandedNote(entry)}
                                className="mt-1.5 self-start flex items-center gap-1 text-xs font-semibold text-indigo-500 hover:text-indigo-700 transition shrink-0"
                              >
                                Read more
                                <ChevronRight className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Confirmation Modal */}
      <ConfirmationModal
        isOpen={isDeleteOpen}
        title="Remove Note"
        description="Are you sure you want to remove this note? The associated task record and hours will be preserved, but the note content will be cleared."
        onConfirm={handleDeleteConfirm}
        onCancel={() => setIsDeleteOpen(false)}
      />

      {/* Note Detail Modal */}
      <NoteDetailModal
        isOpen={!!expandedNote}
        entry={expandedNote}
        onClose={() => setExpandedNote(null)}
        onEdit={(entry) => { handleEditStart(entry); }}
        onCopy={handleCopyToClipboard}
        highlightText={highlightText}
        searchQuery={searchQuery}
      />
    </div>
  );
}
