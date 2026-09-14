import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

import {
  Search,
  ArrowRight,
  Maximize,
  Minimize,
  Command,
} from 'lucide-react';

import { pamNavCommands, patchNavCommands, getCommandPaletteCommandsForSIEM } from '../../helper/commandPalletteArrays';
import { fetchConfig } from '../../config';




export default function CommandPalette({ isOpen, onClose, onNavigate }) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [commands, setCommands] = useState([]);
  const location = window.location?.pathname;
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

  // Check fullscreen status and handle commands based on config
  useEffect(() => {
    const parseConfigProducts = async () => {
      try {
        const cfg = await fetchConfig();
        const json = JSON.parse(cfg?.Configuration || '{}');
        const siem = json[0]?.siem || {};
        const names = [];
        if (siem?.dashboard === '1' && siem?.comprehensive === '1') names.push('SIEM');
        if (siem?.syslog === '1' && siem?.comprehensive === '1') names.push('Syslog');
        return names;
      } catch (error) {
        console.error('Error parsing config:', error);
        return [];
      }
    };

    const checkFullscreen = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    const handleCommands = async () => {
      if (location.startsWith('/patch')) {
        setCommands(patchNavCommands);
      } else if (location.startsWith("/siem")) {
        // Parse config to determine which products are available
        const availableProducts = await parseConfigProducts();
        console.log('Available products for SIEM:', availableProducts);

        // Use the existing function to get the appropriate commands based on config
        const siemCommands = getCommandPaletteCommandsForSIEM(availableProducts);
        setCommands(siemCommands);
      } else if (location.startsWith("/pam")) {
        setCommands(pamNavCommands);
      }
    };

    handleCommands();

    document.addEventListener('fullscreenchange', checkFullscreen);
    return () => document.removeEventListener('fullscreenchange', checkFullscreen);
  }, []);

  const executeCommand = (command) => {
    switch (command.action) {
      case 'navigate':
        if (onNavigate) {
          onNavigate(command.path);
        }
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
                        className={`w-full flex items-center px-3 py-2 rounded-md text-left transition-colors ${isSelected
                          ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                          : 'hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-900 dark:text-gray-100'
                          }`}
                      >
                        <command.icon className={`h-5 w-5 mr-3 ${isSelected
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