import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../supabaseClient';
import { useToast } from '../context/ToastContext';
import { Plus, Edit2, Trash2, Settings, Play, RefreshCw } from 'lucide-react';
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

export default function ProcessView() {
  const [processes, setProcesses] = useState([]);
  const [taskEntries, setTaskEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const { addToast } = useToast();

  // Create/Edit State
  const [isOpenModal, setIsOpenModal] = useState(false);
  const [editingProcess, setEditingProcess] = useState(null);
  const [processNameInput, setProcessNameInput] = useState('');
  const [excludeFromAnalytics, setExcludeFromAnalytics] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);

  // Delete State
  const [deletingProcess, setDeletingProcess] = useState(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  // LocalStorage helpers for analytics exclusion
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
    if (HARDCODED_EXCLUDED.includes(n)) return; // hardcoded, skip
    const current = getUserExcluded();
    if (exclude) {
      if (!current.includes(n)) {
        localStorage.setItem('pa_excluded_process_names', JSON.stringify([...current, n]));
      }
    } else {
      localStorage.setItem('pa_excluded_process_names', JSON.stringify(current.filter(x => x !== n)));
    }
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch processes
      const { data: procData, error: procErr } = await supabase
        .from('processes')
        .select('*')
        .order('process_name', { ascending: true });
        
      if (procErr) throw procErr;
      setProcesses(procData || []);

      // Fetch task entries (to calculate usage counts)
      const { data: taskData, error: taskErr } = await supabase
        .from('task_entries')
        .select('id, process_id');
        
      if (taskErr) throw taskErr;
      setTaskEntries(taskData || []);
    } catch (err) {
      console.error("Error fetching process data:", err);
      addToast(err.message || "Failed to load processes", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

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

  // Compute tasks count per process
  const getUsageCount = (processId) => {
    return taskEntries.filter(t => t.process_id === processId).length;
  };

  const handleOpenAdd = () => {
    setEditingProcess(null);
    setProcessNameInput('');
    setExcludeFromAnalytics(false);
    setIsOpenModal(true);
  };

  const handleOpenEdit = (proc) => {
    setEditingProcess(proc);
    setProcessNameInput(proc.process_name);
    setExcludeFromAnalytics(isProcessExcluded(proc.process_name));
    setIsOpenModal(true);
  };

  const handleSaveProcess = async (e) => {
    e.preventDefault();
    if (!processNameInput.trim()) {
      addToast("Process name cannot be empty", "warning");
      return;
    }

    setModalLoading(true);
    try {
      if (editingProcess) {
        const { error } = await supabase
          .from('processes')
          .update({ process_name: processNameInput.trim() })
          .eq('id', editingProcess.id);

        if (error) throw error;
        // If name changed, remove old exclusion entry and apply new
        const oldName = editingProcess.process_name.trim().toLowerCase();
        const current = getUserExcluded().filter(n => n !== oldName);
        const newName = processNameInput.trim().toLowerCase();
        const updated = excludeFromAnalytics && !HARDCODED_EXCLUDED.includes(newName)
          ? [...current, newName]
          : current;
        localStorage.setItem('pa_excluded_process_names', JSON.stringify(updated));
        addToast("Process updated successfully", "success");
      } else {
        const { error } = await supabase
          .from('processes')
          .insert({ process_name: processNameInput.trim() });

        if (error) throw error;
        saveExclusion(processNameInput.trim(), excludeFromAnalytics);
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

  const handleDeleteTrigger = (proc) => {
    setDeletingProcess(proc);
    setIsDeleteOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deletingProcess) return;

    try {
      const { error } = await supabase
        .from('processes')
        .delete()
        .eq('id', deletingProcess.id);

      if (error) throw error;

      // Remove from analytics exclusion list if present
      saveExclusion(deletingProcess.process_name, false);
      addToast(`Deleted "${deletingProcess.process_name}" and its associated tasks!`, "success");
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
      const inserts = DEFAULT_TEMPLATES.map(name => ({ process_name: name }));
      const { error } = await supabase
        .from('processes')
        .insert(inserts);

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
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h2 className="text-2xl lg:text-3xl font-extrabold text-slate-800 tracking-tight">Process Master</h2>
          <p className="text-sm text-slate-500 mt-1">Configure and manage standard processes utilized in your daily activities.</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={fetchData}
            className="p-2.5 bg-white border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 transition"
            title="Refresh list"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm rounded-xl shadow-lg shadow-indigo-100 transition"
          >
            <Plus className="w-5 h-5" />
            <span>Add Process</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
          <span className="text-slate-400 font-medium text-sm mt-4">Loading master processes...</span>
        </div>
      ) : processes.length === 0 ? (
        // Empty State with default generator
        <div className="bg-white rounded-3xl border border-slate-200 p-8 lg:p-16 text-center max-w-xl mx-auto shadow-sm shadow-slate-100/50 mt-10">
          <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400 border border-slate-100 mx-auto mb-6">
            <Settings className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">No processes configured</h3>
          <p className="text-sm text-slate-500 max-w-xs mx-auto mt-2 mb-8">
            Processes are needed as categorization options in task entries. Add them individually or load default templates.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-3">
            <button
              onClick={handlePopulateDefaults}
              className="flex items-center justify-center gap-2 px-5 py-3 border border-indigo-200 text-indigo-700 hover:bg-indigo-50 font-semibold text-sm rounded-xl transition"
            >
              <Play className="w-4 h-4 text-indigo-600" />
              <span>Populate Default Templates</span>
            </button>
            <button
              onClick={handleOpenAdd}
              className="px-5 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm rounded-xl shadow-lg shadow-indigo-100 transition"
            >
              Add Custom Process
            </button>
          </div>
        </div>
      ) : (
        /* Processes list card */
        <div className="bg-white border border-slate-200 rounded-3xl shadow-sm shadow-slate-100/50 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-700">All Processes ({processes.length})</span>
            <span className="text-xs text-slate-400">Linked tasks will automatically cascade delete</span>
          </div>

          <div className="divide-y divide-slate-100">
            {processes.map((proc, index) => {
              const usageCount = getUsageCount(proc.id);
              return (
                <div key={proc.id} className="px-4 sm:px-6 py-3.5 flex items-center justify-between hover:bg-slate-50/30 transition gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-xs text-slate-400 font-mono w-5 shrink-0">{(index + 1).toString().padStart(2, '0')}</span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-semibold text-slate-800 truncate">{proc.process_name}</h4>
                        {isProcessExcluded(proc.process_name) && (
                          <span className="hidden sm:inline-flex shrink-0 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-md uppercase tracking-wide">
                            Excluded
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5 hidden sm:block">
                        Created on {new Date(proc.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 sm:gap-4 shrink-0">
                    {/* Badge showing usage */}
                    <span className={`hidden sm:inline-flex px-2.5 py-1 text-xs font-semibold rounded-lg ${
                      usageCount > 0 
                        ? 'bg-indigo-50 text-indigo-700 border border-indigo-100' 
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                    }`}>
                      {usageCount} {usageCount === 1 ? 'task' : 'tasks'}
                    </span>
                    {/* Mobile compact badge */}
                    <span className={`sm:hidden px-1.5 py-0.5 text-[10px] font-bold rounded-md ${
                      usageCount > 0 
                        ? 'bg-indigo-50 text-indigo-700' 
                        : 'bg-slate-100 text-slate-500'
                    }`}>
                      {usageCount}
                    </span>

                    {/* Action buttons */}
                    <div className="flex items-center gap-0.5">
                      <button
                        onClick={() => handleOpenEdit(proc)}
                        className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-slate-800 rounded-lg transition"
                        title="Edit process"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteTrigger(proc)}
                        className="p-1.5 hover:bg-rose-50 text-slate-500 hover:text-rose-600 rounded-lg transition"
                        title="Delete process"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Edit / Add Modal */}
      {isOpenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="relative bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-zoom-in">
            <form onSubmit={handleSaveProcess}>
              <div className="p-6">
                <h3 className="text-lg font-bold text-slate-900">
                  {editingProcess ? 'Edit Process Name' : 'Add New Process'}
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Processes are used to categorize and filter task inputs in the tracker.
                </p>

                <div className="mt-4">
                  <label htmlFor="modal_proc_name" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Process Name
                  </label>
                  <input
                    id="modal_proc_name"
                    type="text"
                    required
                    placeholder="e.g. Data Verification"
                    value={processNameInput}
                    onChange={(e) => setProcessNameInput(e.target.value)}
                    className="block w-full border border-slate-200 rounded-xl px-3.5 py-2.5 mt-1.5 focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 outline-none text-sm transition"
                    autoFocus
                  />
                </div>

                {/* Analytics exclusion toggle */}
                <label className={`flex items-start gap-3 mt-4 cursor-pointer p-3 rounded-xl border transition ${
                  excludeFromAnalytics
                    ? 'bg-amber-50 border-amber-200'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}>
                  <input
                    type="checkbox"
                    checked={excludeFromAnalytics}
                    onChange={(e) => setExcludeFromAnalytics(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-indigo-600 cursor-pointer shrink-0"
                    disabled={HARDCODED_EXCLUDED.includes(processNameInput.trim().toLowerCase())}
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-700">
                      Exclude from analytics
                      {HARDCODED_EXCLUDED.includes(processNameInput.trim().toLowerCase()) && (
                        <span className="ml-2 text-xs text-amber-600 font-medium">(always excluded)</span>
                      )}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                      Tasks logged under this process won&apos;t count in dashboard KPIs or charts — useful for non-work time like Meetings, Breaks, or Onboarding.
                    </p>
                  </div>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-50 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsOpenModal(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={modalLoading}
                  className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-lg shadow-indigo-100 transition disabled:opacity-50"
                >
                  {modalLoading ? 'Saving...' : 'Save Process'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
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
