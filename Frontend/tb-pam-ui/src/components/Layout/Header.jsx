import React, { useState, useEffect } from 'react';
import { Bell, User, LogOut, Search, Command } from 'lucide-react';
// import { useAuth } from '../../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import ThemeToggle from '../Common/ThemeToggle';
import CommandPalette from '../Common/CommandPalette';

export default function Header() {
  // const { user, logout } = useAuth();
  const user = JSON.parse(localStorage.getItem("user_info"));

  // console.log(user)

  // let user = {}
  // let logout = ()=>{}
  const navigate = useNavigate();
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  // Keyboard shortcut for command palette (Ctrl/Cmd + K)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleLogout = () => {
    logout();
    toast.success('Logged out successfully', { id: 'logout-success-toast' });
    navigate('/login');
  };

  return (
    <>
      <header className="bg-white dark:bg-gray-900 shadow-sm border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between px-6 py-4">
          <div className="flex items-center">
            <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">
              {/* Patch Management */}
            </h1>
          </div>
          
          <div className="flex items-center space-x-4">
            <ThemeToggle />
            
            {/* Search Bar near notifications */}
            <button
              onClick={() => setIsCommandPaletteOpen(true)}
              className="flex items-center px-3 py-2 text-sm text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-750 hover:border-gray-300 dark:hover:border-gray-600 transition-colors group min-w-[200px]"
              title="Search pages and actions (Ctrl+K)"
            >
              <Search className="h-4 w-4 mr-2 text-gray-400 dark:text-gray-500" />
              <span className="flex-1 text-left">Search...</span>
              <div className="flex items-center space-x-1 text-xs text-gray-400 dark:text-gray-500">
                <kbd className="px-1 py-0.5 bg-white dark:bg-gray-700 rounded border border-gray-200 dark:border-gray-600 font-mono">
                  <Command className="h-2.5 w-2.5" />
                </kbd>
                <span>K</span>
              </div>
            </button>
            
            <button className="p-2 text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors">
              <Bell className="h-5 w-5" />
            </button>
            
            <div className="flex items-center space-x-3">
              <div className="flex items-center space-x-2">
                <div className="relative">
                  <div className="w-8 h-8 bg-blue-600 dark:bg-blue-500 rounded-full flex items-center justify-center">
                    <User className="h-4 w-4 text-white" />
                  </div>
                  {/* Status indicator */}
                  <div className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-gray-900 ${
                    user?.status === 'inactive' ? 'bg-red-500' : 'bg-green-500'
                  }`} title={user?.status === 'inactive' ? 'Inactive' : 'Active'}></div>
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    {user?.username || 'User'}
                  </span>
                  <span className={`text-xs font-medium ${
                    user?.status === 'inactive' ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'
                  }`}>
                    {user?.status === 'inactive' ? 'Inactive' : 'Active'}
                  </span>
                </div>
              </div>
              
              <button 
                onClick={handleLogout}
                className="p-2 text-gray-400 hover:text-red-600 dark:text-gray-300 dark:hover:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
                title="Logout"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Command Palette */}
      <CommandPalette 
        isOpen={isCommandPaletteOpen} 
        onClose={() => setIsCommandPaletteOpen(false)} 
      />
    </>
  );
}