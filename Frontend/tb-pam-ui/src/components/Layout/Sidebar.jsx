import React, { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
 
const Indent = ({ depth }) => {
  const depthToPadding = [
    'pl-2',
    'pl-4',
    'pl-6',
    'pl-8',
    'pl-10',
    'pl-12',
  ];
  const cls = depthToPadding[Math.min(depth, depthToPadding.length - 1)];
  return <span className={`inline-block ${cls}`} />;
};

 const SidebarItem = ({ item, depth = 0, isCollapsed }) => {
  const hasChildren = Array.isArray(item.childList) && item.childList.length > 0;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (isCollapsed) {
      setOpen(false);
    }
  }, [isCollapsed]);

  if (hasChildren || item.keyparameter) {
    const label = item.keyparameter || item.name || 'Untitled';
    return (
      <div className="flex flex-col">
        <button
          onClick={() => setOpen((prev) => !prev)}
          className="group flex items-center px-2 py-2 text-sm font-medium rounded-md transition-all duration-200 relative text-gray-400/80 dark:text-gray-500 hover:bg-gray-800/60 dark:hover:bg-gray-800/80 hover:text-white border-l-[3px] border-transparent"
        >
          {!isCollapsed && <Indent depth={depth} />}
          {item.icon && (
            <item.icon
              className={`flex-shrink-0 h-5 w-5 opacity-55 group-hover:opacity-90 transition-opacity ${isCollapsed ? 'mx-auto' : 'mr-3'}`}
              aria-hidden="true"
            />
          )}
          <span className="flex-1 text-left truncate">{label}</span>
          <span
            className={`ml-2 transform transition-transform duration-200 ${open ? 'rotate-90' : 'rotate-0'}`}
            aria-hidden="true"
          >
            ›
          </span>
        </button>
        <div className={`${open ? 'block' : 'hidden'}`}>
          {Array.isArray(item.childList) && item.childList.map((child, idx) => (
            <SidebarItem
              // eslint-disable-next-line react/no-array-index-key
              key={`${label}-${child.id || child.name || child.keyparameter || idx}`}
              item={child}
              depth={depth + 1}
            />
          ))}
        </div>
      </div>
    );
  }

  // Leaf link item
  return (
    <NavLink
      key={item.id}
      to={item.href}
      className={({ isActive }) =>
        `group flex items-center px-2 py-2 text-sm font-medium rounded-md transition-all duration-200 relative border-l-[3px] ${
          isActive
            ? 'bg-gradient-to-r from-blue-500/20 via-blue-500/10 to-transparent text-white border-blue-500 shadow-sm shadow-blue-500/10'
            : 'text-gray-400/85 dark:text-gray-500 hover:bg-gray-800/50 dark:hover:bg-gray-800/70 hover:text-white border-transparent hover:border-blue-400/40'
        }`
      }
      title={isCollapsed ? item.name : ''}
    >
      {({ isActive }) => (
        <>
          {!isCollapsed && <Indent depth={depth} />}
          {item.icon && (
            <item.icon
              className={`flex-shrink-0 h-5 w-5 transition-opacity ${
                isCollapsed ? "mx-auto" : "mr-3"
              } ${isActive ? "opacity-100" : "opacity-55 group-hover:opacity-90"}`}
              aria-hidden="true"
            />
          )}
          {!isCollapsed && (
            <span className="transition-opacity duration-300 truncate">{item.name}</span>
          )}

          {isCollapsed && (
            <div className="absolute left-full ml-2 px-2 py-1 bg-gray-800 text-white text-sm rounded-md opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap z-50">
              {item.name}
            </div>
          )}
        </>
      )}
    </NavLink>
  );
};

export default function Sidebar({toolName=null, navigation}) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const toggleSidebar = () => {
    setIsCollapsed(!isCollapsed);
  };

  return (
    <div className={`flex flex-col h-full bg-gray-900 dark:bg-gray-950 transition-all duration-300 ease-in-out ${
      isCollapsed ? 'w-16' : 'w-60'
    }`}>
      {/* Header with Clickable Logo */}
      {toolName && (
      <div className="flex items-center justify-center h-16 px-4 bg-gray-800 dark:bg-gray-900">
        <button
          onClick={toggleSidebar}
          className="flex items-center justify-center transition-all duration-300 ease-in-out focus:outline-none rounded-full"
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {/* Circular Logo */}
          <div className="relative">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 p-1 transition-all duration-300">
              <div className="w-full h-full rounded-full bg-white flex items-center justify-center overflow-hidden transition-colors duration-300">
                <img 
                  src="/logo.JPG" 
                  alt="Logo" 
                  className="w-6 h-6 object-cover transition-transform duration-300" 
                />
              </div>
            </div>
          </div>
          
          {/* App Name */}
          {!isCollapsed && (
            <div className="ml-3 overflow-hidden">
              <span className="text-xl font-bold text-white transition-all duration-300 block animate-fadeInRight">
                {toolName}
              </span>
            </div>
          )}
          </button>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 min-h-0 px-2 py-4 space-y-1 overflow-y-auto pr-2 pb-8">
        {navigation.map((item) => (
          <SidebarItem key={item.id || item.keyparameter} item={item} depth={0} isCollapsed={isCollapsed} />
        ))}
      </nav>

      {/* Custom CSS for animations */}
      <style>{`
        @keyframes fadeInRight {
          from {
            opacity: 0;
            transform: translateX(-10px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
        
        .animate-fadeInRight {
          animation: fadeInRight 0.3s ease-out;
        }
      `}</style>
    </div>
  );
}
