import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Search, 
  ArrowRight, 
  Maximize, 
  Minimize, 
  Command,
  LayoutDashboard,
  Server,
  Users,
  Package,
  HardDrive,
  ShieldAlert,
  Crosshair,
  Hammer,
  CheckSquare,
  Rocket,
  Clock,
  BarChart3,
  Network,
  UserCheck,
  Eye,
  Monitor,
  AlertTriangle,
  Calendar,
  Activity,
  FileText,
  Building,
  ShieldCheck,
  Upload,
  Target,
  Key,
  Wrench,
  Settings
} from 'lucide-react';

const commands = [
  // Navigation Commands
  { id: 'nav-dashboard', name: 'Dashboard', description: 'View system overview', icon: LayoutDashboard, action: 'navigate', path: '/', category: 'Navigation' },
  { id: 'nav-assets', name: 'Assets', description: 'Manage IT infrastructure assets', icon: Server, action: 'navigate', path: '/assets', category: 'Navigation' },
  { id: 'nav-groups', name: 'Maintenance Groups', description: 'Manage maintenance groups', icon: Users, action: 'navigate', path: '/groups', category: 'Navigation' },
  { id: 'nav-software', name: 'Software', description: 'Manage software inventory', icon: Package, action: 'navigate', path: '/software', category: 'Navigation' },
  { id: 'nav-patch-repo', name: 'Patch Repository', description: 'Browse patch repository', icon: HardDrive, action: 'navigate', path: '/patch-repository', category: 'Navigation' },
  { id: 'nav-vulnerabilities', name: 'Vulnerabilities', description: 'View security vulnerabilities', icon: ShieldAlert, action: 'navigate', path: '/vulnerabilities', category: 'Navigation' },
  // { id: 'nav-mitre', name: 'MITRE ATT&CK', description: 'View MITRE ATT&CK framework', icon: Crosshair, action: 'navigate', path: '/mitre-attack', category: 'Navigation' },
  { id: 'nav-policies', name: 'Automation Policies', description: 'Manage automation policies', icon: Hammer, action: 'navigate', path: '/automation', category: 'Navigation' },
  { id: 'nav-approval', name: 'Patch Approval', description: 'Review and approve patches', icon: CheckSquare, action: 'navigate', path: '/patch/approval', category: 'Navigation' },
  { id: 'nav-deployment', name: 'Deployment', description: 'Deploy patches to systems', icon: Rocket, action: 'navigate', path: '/deploy/tabs', category: 'Navigation' },
  { id: 'nav-status', name: 'Patch Status', description: 'Monitor patch deployment status', icon: Clock, action: 'navigate', path: '/patch/status', category: 'Navigation' },
  { id: 'nav-reports', name: 'Reports', description: 'View system reports', icon: BarChart3, action: 'navigate', path: '/reports', category: 'Navigation' },
  // { id: 'nav-integrations', name: 'Integrations', description: 'Manage external integrations', icon: Network, action: 'navigate', path: '/integrations', category: 'Navigation' },
  // { id: 'nav-users', name: 'User Management', description: 'Manage system users', icon: UserCheck, action: 'navigate', path: '/user/management', category: 'Navigation' },

  // Deployment Sub-pages
  { id: 'nav-linux-deploy', name: 'Linux Deployment', description: 'Deploy patches to Linux systems', icon: Rocket, action: 'navigate', path: '/deploy/tabs?tab=linux', category: 'Deployment' },
  { id: 'nav-windows-deploy', name: 'Windows Deployment', description: 'Deploy patches to Windows systems', icon: Rocket, action: 'navigate', path: '/deploy/tabs?tab=windows', category: 'Deployment' },

  // Quick Actions
  { id: 'action-fullscreen', name: 'Toggle Fullscreen', description: 'Enter or exit fullscreen mode', icon: Maximize, action: 'fullscreen', category: 'Actions' },
  { id: 'action-refresh', name: 'Refresh Page', description: 'Reload the current page', icon: Activity, action: 'refresh', category: 'Actions' },

  // Hidden/Commented Pages (for future use)
  // { id: 'nav-hardware', name: 'Hardware Inventory', description: 'View hardware inventory', icon: Monitor, action: 'navigate', path: '/hardware', category: 'Navigation' },
  // { id: 'nav-scenarios', name: 'Risk Scenarios', description: 'Manage risk scenarios', icon: AlertTriangle, action: 'navigate', path: '/scenarios', category: 'Navigation' },
  // { id: 'nav-plans', name: 'Patch Plans', description: 'Manage patch plans', icon: Calendar, action: 'navigate', path: '/plans', category: 'Navigation' },
  // { id: 'nav-monitoring', name: 'Monitoring', description: 'System monitoring', icon: Activity, action: 'navigate', path: '/monitoring', category: 'Navigation' },
  // { id: 'nav-audit', name: 'Audit Reports', description: 'View audit reports', icon: FileText, action: 'navigate', path: '/audit-reports', category: 'Navigation' },
];

export default function CommandPalette({ isOpen, onClose }) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const navigate = useNavigate();
  const searchRef = useRef(null);

  // Filter commands based on search query
  const filteredCommands = commands.filter(command =>
    command.name.toLowerCase().includes(query.toLowerCase()) ||
    command.description.toLowerCase().includes(query.toLowerCase()) ||
    command.category.toLowerCase().includes(query.toLowerCase())
  );

  // Group commands by category
  const groupedCommands = filteredCommands.reduce((groups, command) => {
    const category = command.category;
    if (!groups[category]) {
      groups[category] = [];
    }
    groups[category].push(command);
    return groups;
  }, {});

  // Handle keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!isOpen) return;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex(prev => 
            prev < filteredCommands.length - 1 ? prev + 1 : 0
          );
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex(prev => 
            prev > 0 ? prev - 1 : filteredCommands.length - 1
          );
          break;
        case 'Enter':
          e.preventDefault();
          if (filteredCommands[selectedIndex]) {
            executeCommand(filteredCommands[selectedIndex]);
          }
          break;
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, selectedIndex, filteredCommands, onClose]);

  // Focus search input when opened
  useEffect(() => {
    if (isOpen && searchRef.current) {
      searchRef.current.focus();
    }
  }, [isOpen]);

  // Reset selection when query changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Check fullscreen status
  useEffect(() => {
    const checkFullscreen = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    document.addEventListener('fullscreenchange', checkFullscreen);
    return () => document.removeEventListener('fullscreenchange', checkFullscreen);
  }, []);

  const executeCommand = (command) => {
    switch (command.action) {
      case 'navigate':
        navigate(command.path);
        break;
      case 'fullscreen':
        toggleFullscreen();
        break;
      case 'refresh':
        window.location.reload();
        break;
      default:
        console.log('Unknown command:', command);
    }
    onClose();
    setQuery('');
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      console.error('Fullscreen toggle failed:', error);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-gray-500 bg-opacity-75 dark:bg-gray-900 dark:bg-opacity-75 command-palette-backdrop transition-all duration-200" onClick={onClose} />
      
      {/* Command Palette */}
      <div className="flex min-h-screen items-start justify-center p-4 pt-16">
        <div className="relative bg-white dark:bg-gray-950 rounded-lg shadow-xl max-w-2xl w-full max-h-[70vh] overflow-hidden border border-gray-200 dark:border-gray-700">
          
          {/* Search Input */}
          <div className="flex items-center px-4 py-3 border-b border-gray-200 dark:border-gray-700">
            <Search className="h-5 w-5 text-gray-400 dark:text-gray-500 mr-3" />
            <input
              ref={searchRef}
              type="text"
              placeholder="Search for pages, actions..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="flex-1 bg-transparent border-none outline-none text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400"
            />
            <div className="flex items-center space-x-1 text-xs text-gray-400 dark:text-gray-500">
              <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-600">
                <Command className="h-3 w-3" />
              </kbd>
              <span>+</span>
              <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-600">K</kbd>
            </div>
          </div>

          {/* Results */}
          <div className="overflow-y-auto max-h-[50vh] scrollbar-thin">
            {Object.keys(groupedCommands).length === 0 ? (
              <div className="p-8 text-center text-gray-500 dark:text-gray-400">
                <Search className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>No results found for "{query}"</p>
              </div>
            ) : (
              Object.entries(groupedCommands).map(([category, commands]) => (
                <div key={category} className="p-2">
                  <div className="px-2 py-1 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
                    {category}
                  </div>
                  {commands.map((command, index) => {
                    const globalIndex = filteredCommands.findIndex(c => c.id === command.id);
                    const isSelected = globalIndex === selectedIndex;
                    return (
                      <button
                        key={command.id}
                        onClick={() => executeCommand(command)}
                        className={`w-full flex items-center px-3 py-2 rounded-md text-left transition-colors ${
                          isSelected
                            ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                            : 'hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-900 dark:text-gray-100'
                        }`}
                      >
                        <command.icon className={`h-5 w-5 mr-3 ${
                          isSelected 
                            ? 'text-blue-600 dark:text-blue-400' 
                            : 'text-gray-400 dark:text-gray-500'
                        }`} />
                        <div className="flex-1 min-w-0">
                          <div className="font-medium truncate">{command.name}</div>
                          <div className="text-sm text-gray-500 dark:text-gray-400 truncate">
                            {command.description}
                          </div>
                        </div>
                        {isSelected && (
                          <ArrowRight className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                        )}
                        {command.action === 'fullscreen' && (
                          <div className="ml-2">
                            {isFullscreen ? (
                              <Minimize className="h-4 w-4 text-gray-400" />
                            ) : (
                              <Maximize className="h-4 w-4 text-gray-400" />
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50">
            <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
              <div className="flex items-center space-x-4">
                <div className="flex items-center space-x-1">
                  <kbd className="px-1.5 py-0.5 bg-white dark:bg-gray-800 rounded border">↑↓</kbd>
                  <span>Navigate</span>
                </div>
                <div className="flex items-center space-x-1">
                  <kbd className="px-1.5 py-0.5 bg-white dark:bg-gray-800 rounded border">↵</kbd>
                  <span>Select</span>
                </div>
                <div className="flex items-center space-x-1">
                  <kbd className="px-1.5 py-0.5 bg-white dark:bg-gray-800 rounded border">Esc</kbd>
                  <span>Close</span>
                </div>
              </div>
              <div className="text-gray-400 dark:text-gray-500">
                {filteredCommands.length} result{filteredCommands.length !== 1 ? 's' : ''}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
} 