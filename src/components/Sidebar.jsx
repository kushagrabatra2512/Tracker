import { useState } from 'react';
import { 
  LayoutDashboard, 
  FileText, 
  BookOpen, 
  Settings, 
  User, 
  LogOut, 
  Menu, 
  X,
  TrendingUp
} from 'lucide-react';

export default function Sidebar({ currentView, setCurrentView, user, onSignOut }) {
  const [isOpen, setIsOpen] = useState(false);

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'entries', label: 'Task Entries', icon: FileText },
    { id: 'learning', label: 'Notes', icon: BookOpen },
    { id: 'processes', label: 'Process List', icon: Settings },
    { id: 'profile', label: 'Profile Settings', icon: User },
  ];

  const handleNavClick = (viewId) => {
    setCurrentView(viewId);
    setIsOpen(false);
  };

  return (
    <>
      {/* Mobile Top Header */}
      <header className="lg:hidden flex items-center justify-between px-4 py-3 bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="flex items-center gap-2 text-indigo-600 font-bold text-lg">
          <TrendingUp className="w-6 h-6 text-indigo-600" />
          <span>Performance Analytics</span>
        </div>
        <button 
          onClick={() => setIsOpen(!isOpen)}
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 transition"
        >
          {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </header>

      {/* Mobile Drawer Backdrop */}
      {isOpen && (
        <div 
          onClick={() => setIsOpen(false)}
          className="lg:hidden fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40 transition-opacity"
        />
      )}

      {/* Sidebar Container (Mobile Slideout + Desktop Persistent Sidebar) */}
      <aside className={`
        fixed inset-y-0 left-0 z-50 lg:z-30 w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-300 ease-in-out
        lg:translate-x-0 lg:sticky lg:top-0 lg:h-screen
        ${isOpen ? 'translate-x-0' : '-translate-x-full lg:transform-none'}
      `}>
        {/* Top Branding */}
        <div>
          <div className="h-16 flex items-center gap-2.5 px-6 border-b border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-200">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-800 tracking-tight leading-tight">PerfAnalytics</h1>
              <span className="text-[10px] text-indigo-600 font-semibold tracking-wider uppercase">SaaS Productivity</span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="p-4 space-y-1">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center gap-3.5 px-4 py-3 text-sm font-medium rounded-xl transition duration-200 ${
                    isActive 
                      ? 'bg-indigo-50 text-indigo-700 shadow-sm shadow-indigo-50/50' 
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Card & Sign Out */}
        <div className="p-4 border-t border-slate-100">
          <div className="flex items-center gap-3 px-3 py-2.5 bg-slate-50 rounded-xl mb-3 border border-slate-100">
            <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center font-bold text-sm text-indigo-700 uppercase shrink-0">
              {user?.email ? user.email.charAt(0) : 'U'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-700 truncate leading-tight">
                {user?.email?.split('@')[0]}
              </p>
              <p className="text-[10px] text-slate-400 truncate leading-none mt-0.5">
                {user?.email}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              onSignOut();
              setIsOpen(false);
            }}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-50 hover:text-rose-700 rounded-xl transition duration-200"
          >
            <LogOut className="w-5 h-5 text-rose-500 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
