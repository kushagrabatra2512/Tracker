import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../supabaseClient';
import { useToast } from '../context/ToastContext';
import { Plus, Edit2, Trash2, Settings, Play, RefreshCw, Star, ChevronDown, ChevronUp, ToggleLeft, ToggleRight } from 'lucide-react';
import ConfirmationModal from '../components/ConfirmationModal';

const DEFAULT_TEMPLATES = [
  "ENT Admin Extraction HQ",
  "ENT Admin Extraction Customer",
  "Meeting",
  "Break",
  "Match Back",
  "QC Call Log",
  "Off Call"
];

const DIFFICULTY_LABELS = { 1: 'Very Easy', 2: 'Easy', 3: 'Medium', 4: 'Hard', 5: 'Very Hard' };
const DIFFICULTY_COLORS = {
  1: 'text-emerald-600 bg-emerald-50 border-emerald-200',
  2: 'text-teal-600 bg-teal-50 border-teal-200',
  3: 'text-amber-600 bg-amber-50 border-amber-200',
  4: 'text-orange-600 bg-orange-50 border-orange-200',
  5: 'text-rose-600 bg-rose-50 border-rose-200',
};

const Stars = ({ level, size = 'sm' }) => {
  const n = level || 0;
  const cls = size === 'sm' ? 'w-3 h-3' : 'w-4 h-4';
  return (
    <span className="flex items-center gap-0.5">
      {[1,2,3,4,5].map(i => (
        <Star key={i} className={`${cls} ${i <= n ? 'text-amber-400 fill-amber-400' : 'text-slate-200 fill-slate-200'}`} />
      ))}
    </span>
  );
};

export default function ProcessView() {
  const [processes, setProcesses] = useState([]);
  const [taskEntries, setTaskEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const { addToast } = useToast();

  const [isOpenModal, setIsOpenModal] = useState(false);
  const [editingProcess, setEditingProcess] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);

  // Form fields
  const [formName, setFormName] = useState('');
  const [formSerial, setFormSerial] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formBenchmark, setFormBenchmark] = useState('');
  const [formDifficulty, setFormDifficulty] = useState(3);
  const [formActive, setFormActive] = useState(true);
  const [formExclude, setFormExclude] = useState(false);

  const [deletingProcess, setDeletingProcess] = useState(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [expandedId, setExpandedId] = useState(null);

  const HARDCODED_EXCLUDED = ['meeting', 'break', 'on boarding', 'onboarding'];

  const getUserExcluded = () => {
    try { return JSON.parse(localStorage.getItem('pa_excluded_process_names') || '[]'); }
    catch { return []; }
  };

  const isProcessExcluded = (name) => {
    const n = (name || '').toLowerCase().trim();
    return HARDCODED_EXCLUDED.includes(n) || getUserExcluded().includes(n);
  };

  const saveExclusion = (name, exclude) => {
    const n = name.trim().toLowerCase();
    if (HARDCODED_EXCLUDED.includes(n)) return;
    const current = getUserExcluded();
    if (exclude) {
      if (!current.includes(n)) localStorage.setItem('pa_excluded_process_names', JSON.stringify([...current, n]));
    } else {
      localStorage.setItem('pa_excluded_process_names', JSON.stringify(current.filter(x => x !== n)));
    }
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const { data: procData, error: procErr } = await supabase
        .from('processes').select('*').order('serial_number', { ascending: true, nullsFirst: false });
      if (procErr) throw procErr;
      setProcesses(procData || []);

      const { data: taskData, error: taskErr } = await supabase
        .from('task_entries').select('id, process_id');
      if (taskErr) throw taskErr;
      setTaskEntries(taskData || []);
    } catch (err) {
      addToast(err.message || "Failed to load processes", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => { if (active) fetchData(); });
    return () => { active = false; };
  }, [fetchData]);

  const getUsageCount = (processId) => taskEntries.filter(t => t.process_id === processId).length;

  const resetForm = () => {
    setFormName('');
    setFormSerial('');
    setFormDescription('');
    setFormBenchmark('');
    setFormDifficulty(3);
    setFormActive(true);
    setFormExclude(false);
  };

  const handleOpenAdd = () => {
    setEditingProcess(null);
    resetForm();
    setIsOpenModal(true);
  };

  const handleOpenEdit = (proc) => {
    setEditingProcess(proc);
    setFormName(proc.process_name || '');
    setFormSerial(proc.serial_number || '');
    setFormDescription(proc.description || '');
    setFormBenchmark(proc.benchmark_output_per_hour != null ? String(proc.benchmark_output_per_hour) : '');
    setFormDifficulty(proc.difficulty_level || 3);
    setFormActive(proc.is_active !== false);
    setFormExclude(isProcessExcluded(proc.process_name));
    setIsOpenModal(true);
  };

  const handleSaveProcess = async (e) => {
    e.preventDefault();
    if (!formName.trim()) { addToast("Process name cannot be empty", "warning"); return; }

    setModalLoading(true);
    try {
      const payload = {
        process_name: formName.trim(),
        serial_number: formSerial.trim() || null,
        description: formDescription.trim() || null,
        benchmark_output_per_hour: formBenchmark !== '' ? parseFloat(formBenchmark) : null,
        difficulty_level: formDifficulty,
        is_active: formActive,
      };

      if (editingProcess) {
        const { error } = await supabase.from('processes').update(payload).eq('id', editingProcess.id);
        if (error) throw error;
        const oldName = editingProcess.process_name.trim().toLowerCase();
        const current = getUserExcluded().filter(n => n !== oldName);
        const newName = formName.trim().toLowerCase();
        const updated = formExclude && !HARDCODED_EXCLUDED.includes(newName) ? [...current, newName] : current;
        localStorage.setItem('pa_excluded_process_names', JSON.stringify(updated));
        addToast("Process updated successfully", "success");
      } else {
        const { error } = await supabase.from('processes').insert(payload);
        if (error) throw error;
        saveExclusion(formName.trim(), formExclude);
        addToast("Process added successfully", "success");
      }
      setIsOpenModal(false);
      fetchData();
    } catch (err) {
      addToast(err.message || "Failed to save process", "error");
    } finally {
      setModalLoading(false);
    }
  };

  const handleToggleActive = async (proc) => {
    try {
      const { error } = await supabase.from('processes').update({ is_active: !proc.is_active }).eq('id', proc.id);
      if (error) throw error;
      setProcesses(prev => prev.map(p => p.id === proc.id ? { ...p, is_active: !p.is_active } : p));
    } catch (err) {
      addToast(err.message || "Failed to update status", "error");
    }
  };

  const handleDeleteTrigger = (proc) => { setDeletingProcess(proc); setIsDeleteOpen(true); };

  const handleDeleteConfirm = async () => {
    if (!deletingProcess) return;
    try {
      const { error } = await supabase.from('processes').delete().eq('id', deletingProcess.id);
      if (error) throw error;
      saveExclusion(deletingProcess.process_name, false);
      addToast(`Deleted "${deletingProcess.process_name}"`, "success");
      setIsDeleteOpen(false);
      setDeletingProcess(null);
      fetchData();
    } catch (err) {
      addToast(err.message || "Failed to delete process", "error");
    }
  };

  const handlePopulateDefaults = async () => {
    setLoading(true);
    try {
      const inserts = DEFAULT_TEMPLATES.map((name, i) => ({ process_name: name, difficulty_level: 3, is_active: true }));
      const { error } = await supabase.from('processes').insert(inserts);
      if (error) throw error;
      addToast("Default templates loaded!", "success");
      fetchData();
    } catch (err) {
      addToast(err.message || "Failed to load default templates", "error");
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 p-6 lg:p-10 bg-slate-50 min-h-screen">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h2 className="text-2xl lg:text-3xl font-extrabold text-slate-800 tracking-tight">Process Master</h2>
          <p className="text-sm text-slate-500 mt-1">Configure processes with benchmarks, difficulty levels, and descriptions.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchData} className="p-2.5 bg-white border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 transition" title="Refresh">
            <RefreshCw className="w-5 h-5" />
          </button>
          <button onClick={handleOpenAdd} className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm rounded-xl shadow-lg shadow-indigo-100 transition">
            <Plus className="w-5 h-5" />
            <span>Add Process</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
          <span className="text-slate-400 font-semibold text-sm mt-4">Loading master processes...</span>
        </div>
      ) : processes.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-8 lg:p-16 text-center max-w-xl mx-auto shadow-sm mt-10">
          <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400 border border-slate-100 mx-auto mb-6">
            <Settings className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">No processes configured</h3>
          <p className="text-sm text-slate-500 max-w-xs mx-auto mt-2 mb-8">
            Add processes with benchmarks and difficulty levels to unlock full analytics.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-3">
            <button onClick={handlePopulateDefaults} className="flex items-center justify-center gap-2 px-5 py-3 border border-indigo-200 text-indigo-700 hover:bg-indigo-50 font-semibold text-sm rounded-xl transition">
              <Play className="w-4 h-4 text-indigo-600" />
              <span>Populate Default Templates</span>
            </button>
            <button onClick={handleOpenAdd} className="px-5 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm rounded-xl shadow-lg shadow-indigo-100 transition">
              Add Custom Process
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-700">All Processes ({processes.length})</span>
            <div className="flex items-center gap-4">
              <span className="text-xs text-slate-400 hidden sm:block">Linked tasks cascade delete on removal</span>
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-lg">
                {processes.filter(p => p.is_active !== false).length} Active
              </span>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {processes.map((proc, index) => {
              const usageCount = getUsageCount(proc.id);
              const isExpanded = expandedId === proc.id;
              const excluded = isProcessExcluded(proc.process_name);
              const isActive = proc.is_active !== false;
              const diffColor = DIFFICULTY_COLORS[proc.difficulty_level] || DIFFICULTY_COLORS[3];

              return (
                <div key={proc.id} className={`transition ${!isActive ? 'opacity-60' : ''}`}>
                  {/* Main row */}
                  <div className="px-4 sm:px-6 py-3.5 flex items-center justify-between hover:bg-slate-50/30 gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {/* Serial + index */}
                      <span className="text-xs text-slate-400 font-mono w-6 shrink-0 text-right">
                        {proc.serial_number || (index + 1).toString().padStart(2, '0')}
                      </span>

                      {/* Name + badges */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-semibold text-slate-800 truncate">{proc.process_name}</h4>
                          {excluded && (
                            <span className="hidden sm:inline-flex shrink-0 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-md uppercase tracking-wide">
                              Excluded
                            </span>
                          )}
                          {!isActive && (
                            <span className="shrink-0 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 bg-slate-100 border border-slate-200 rounded-md uppercase tracking-wide">
                              Inactive
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 mt-0.5">
                          {proc.difficulty_level && <Stars level={proc.difficulty_level} />}
                          {proc.benchmark_output_per_hour != null && (
                            <span className="text-[10px] text-slate-400 font-medium hidden sm:block">
                              Benchmark: <strong className="text-slate-600">{proc.benchmark_output_per_hour}/hr</strong>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                      {/* Difficulty badge — desktop */}
                      {proc.difficulty_level && (
                        <span className={`hidden md:inline-flex px-2 py-0.5 text-[10px] font-bold rounded-lg border ${diffColor}`}>
                          {DIFFICULTY_LABELS[proc.difficulty_level]}
                        </span>
                      )}

                      {/* Usage count */}
                      <span className={`hidden sm:inline-flex px-2.5 py-1 text-xs font-semibold rounded-lg ${usageCount > 0 ? 'bg-indigo-50 text-indigo-700 border border-indigo-100' : 'bg-slate-100 text-slate-500 border border-slate-200'}`}>
                        {usageCount} {usageCount === 1 ? 'task' : 'tasks'}
                      </span>

                      {/* Active toggle */}
                      <button
                        onClick={() => handleToggleActive(proc)}
                        className={`p-1.5 rounded-lg transition ${isActive ? 'text-emerald-600 hover:bg-emerald-50' : 'text-slate-400 hover:bg-slate-100'}`}
                        title={isActive ? 'Mark inactive' : 'Mark active'}
                      >
                        {isActive ? <ToggleRight className="w-5 h-5" /> : <ToggleLeft className="w-5 h-5" />}
                      </button>

                      {/* Expand details */}
                      <button
                        onClick={() => setExpandedId(isExpanded ? null : proc.id)}
                        className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-700 rounded-lg transition"
                        title="View details"
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>

                      {/* Edit / Delete */}
                      <div className="flex items-center gap-0.5">
                        <button onClick={() => handleOpenEdit(proc)} className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-slate-800 rounded-lg transition" title="Edit">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleDeleteTrigger(proc)} className="p-1.5 hover:bg-rose-50 text-slate-500 hover:text-rose-600 rounded-lg transition" title="Delete">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Expanded details */}
                  {isExpanded && (
                    <div className="px-6 pb-4 pt-1 bg-slate-50/50 border-t border-slate-100">
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Description</p>
                          <p className="text-slate-600 leading-relaxed">{proc.description || <span className="text-slate-300 italic">No description</span>}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Benchmark Output/Hr</p>
                          <p className="text-slate-700 font-bold text-base">{proc.benchmark_output_per_hour != null ? `${proc.benchmark_output_per_hour}` : <span className="text-slate-300 text-xs italic">Not set</span>}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Difficulty</p>
                          <div className="flex flex-col gap-1">
                            <Stars level={proc.difficulty_level} size="md" />
                            {proc.difficulty_level && (
                              <span className={`self-start px-2 py-0.5 text-[10px] font-bold rounded border ${diffColor}`}>
                                {DIFFICULTY_LABELS[proc.difficulty_level]}
                              </span>
                            )}
                          </div>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Created</p>
                          <p className="text-slate-600">{new Date(proc.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {isOpenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="relative bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-zoom-in max-h-[90vh] overflow-y-auto">
            <form onSubmit={handleSaveProcess}>
              <div className="p-6 space-y-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {editingProcess ? 'Edit Process' : 'Add New Process'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">Configure process details, benchmarks, and difficulty.</p>
                </div>

                {/* Name + Serial */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Process Name *</label>
                    <input
                      type="text" required placeholder="e.g. Data Verification"
                      value={formName} onChange={e => setFormName(e.target.value)}
                      className="block w-full border border-slate-200 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 outline-none text-sm transition"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Serial No.</label>
                    <input
                      type="text" placeholder="e.g. P01"
                      value={formSerial} onChange={e => setFormSerial(e.target.value)}
                      className="block w-full border border-slate-200 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 outline-none text-sm transition"
                    />
                  </div>
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Description</label>
                  <textarea
                    placeholder="Describe what this process involves..."
                    rows={2} value={formDescription} onChange={e => setFormDescription(e.target.value)}
                    className="block w-full border border-slate-200 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 outline-none text-sm resize-none transition"
                  />
                </div>

                {/* Benchmark + Difficulty */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Benchmark Output/Hr</label>
                    <input
                      type="number" min="0" step="0.1" placeholder="e.g. 35"
                      value={formBenchmark} onChange={e => setFormBenchmark(e.target.value)}
                      className="block w-full border border-slate-200 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 outline-none text-sm transition"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Difficulty Level</label>
                    <select
                      value={formDifficulty} onChange={e => setFormDifficulty(Number(e.target.value))}
                      className="block w-full border border-slate-200 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 outline-none text-sm transition bg-white"
                    >
                      {[1,2,3,4,5].map(n => (
                        <option key={n} value={n}>{n} – {DIFFICULTY_LABELS[n]}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Stars preview */}
                <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <Stars level={formDifficulty} size="md" />
                  <span className="text-xs font-semibold text-slate-600">{DIFFICULTY_LABELS[formDifficulty]}</span>
                </div>

                {/* Active status */}
                <label className={`flex items-center gap-3 cursor-pointer p-3 rounded-xl border transition ${formActive ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200'}`}>
                  <input type="checkbox" checked={formActive} onChange={e => setFormActive(e.target.checked)} className="w-4 h-4 accent-emerald-600 cursor-pointer shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-700">Active Process</p>
                    <p className="text-xs text-slate-400 mt-0.5">Inactive processes are hidden from entry dropdowns.</p>
                  </div>
                </label>

                {/* Analytics exclusion */}
                <label className={`flex items-start gap-3 cursor-pointer p-3 rounded-xl border transition ${formExclude ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'}`}>
                  <input
                    type="checkbox" checked={formExclude} onChange={e => setFormExclude(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-indigo-600 cursor-pointer shrink-0"
                    disabled={HARDCODED_EXCLUDED.includes(formName.trim().toLowerCase())}
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-700">
                      Exclude from analytics
                      {HARDCODED_EXCLUDED.includes(formName.trim().toLowerCase()) && (
                        <span className="ml-2 text-xs text-amber-600 font-medium">(always excluded)</span>
                      )}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                      Tasks under this process won't count in KPIs or charts — for Meetings, Breaks, etc.
                    </p>
                  </div>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-50 border-t border-slate-100">
                <button type="button" onClick={() => setIsOpenModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition">
                  Cancel
                </button>
                <button type="submit" disabled={modalLoading} className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-lg shadow-indigo-100 transition disabled:opacity-50">
                  {modalLoading ? 'Saving...' : 'Save Process'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={isDeleteOpen}
        title="Confirm Process Deletion"
        description={`Are you sure you want to delete "${deletingProcess?.process_name}"? WARNING: This will cascade delete all ${getUsageCount(deletingProcess?.id)} task entries associated with it.`}
        confirmText="Yes, delete everything"
        onConfirm={handleDeleteConfirm}
        onCancel={() => setIsDeleteOpen(false)}
      />
    </div>
  );
}
