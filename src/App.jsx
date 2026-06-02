import { useState } from 'react';
import { useAuth } from './context/AuthContext';
import Sidebar from './components/Sidebar';
import LoginView from './views/LoginView';
import DashboardView from './views/DashboardView';
import TaskHistoryView from './views/TaskHistoryView';
import ProcessView from './views/ProcessView';
import LearningJournalView from './views/LearningJournalView';
import ProfileView from './views/ProfileView';

function AppContent() {
  const { user, loading, signOut } = useAuth();
  const [currentView, setCurrentView] = useState('dashboard');

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center">
        <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
        <span className="text-slate-400 font-semibold text-sm mt-4">Loading your workspace...</span>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  return (
    <div className="flex flex-col lg:flex-row min-h-screen w-full bg-slate-50">
      {/* Sidebar Navigation */}
      <Sidebar 
        currentView={currentView} 
        setCurrentView={setCurrentView} 
        user={user} 
        onSignOut={signOut} 
      />

      {/* Main View Area */}
      <main className="flex-1 min-w-0 overflow-y-auto">
        {currentView === 'dashboard' && <DashboardView />}
        {currentView === 'entries' && <TaskHistoryView />}
        {currentView === 'learning' && <LearningJournalView />}
        {currentView === 'processes' && <ProcessView />}
        {currentView === 'profile' && <ProfileView />}
      </main>
    </div>
  );
}

export default function App() {
  return <AppContent />;
}
