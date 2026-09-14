import React, { useEffect, useState, useRef } from "react";
import logoImage from "../../../../public/images/logo.png";
import { ArrowLeft, ChevronsUpDown, Command } from "lucide-react";
import { useRealm } from "../../../context/RealmContext";
import RealmSelector from "../RealmSelector";

const Indent = ({ depth }) => {
  const depthToPadding = ["pl-2", "pl-4", "pl-6", "pl-8", "pl-10", "pl-12"];
  const cls = depthToPadding[Math.min(depth, depthToPadding.length - 1)];
  return <span className={`inline-block ${cls}`} />;
};

const SidebarItem = ({
  item,
  depth = 0,
  isCollapsed,
  onNavigate,
  currentPath,
  userRole = [],
}) => {
 
  const hasChildren =
    Array.isArray(item.childList) && item.childList.length > 0;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (isCollapsed) setOpen(false);
  }, [isCollapsed]);

  if (hasChildren || item.keyparameter) {
    // console.log("this is the item ", item.name)
    const label = item.keyparameter || item.name || "Untitled";
    return (
      <div className="flex flex-col">
        <button
          onClick={() => setOpen((prev) => !prev)}
          className={`group flex items-center px-2 py-2 text-sm font-medium rounded-md transition-all duration-200 relative 
            text-gray-700 dark:text-gray-300 
            hover:bg-gray-200 dark:hover:bg-gray-800 
            hover:text-gray-900 dark:hover:text-white 
            border-l-4 border-transparent`}
        >
          {!isCollapsed && <Indent depth={depth} />}
          {item.icon && (
            <item.icon
              className={`flex-shrink-0 h-5 w-5 ${isCollapsed ? "mx-auto" : "mr-3"
                }`}
              aria-hidden="true"
            />
          )}
          <span className="flex-1 text-left truncate">{label}</span>
          <span
            className={`ml-2 transform transition-transform duration-200 ${open ? "rotate-90" : "rotate-0"
              }`}
            aria-hidden="true"
          >
            ›
          </span>
        </button>
        <div className={`${open ? "block" : "hidden"}`}>
          {Array.isArray(item.childList) &&
            item.childList
              .filter(
                (child) =>
                  !child.roles ||
                  child.roles.some(
                    (role) => userRole && userRole.includes(role)
                  )
              )
              .map((child, idx) => (
                <SidebarItem
                  // eslint-disable-next-line react/no-array-index-key
                  key={`${label}-${child.id || child.name || child.keyparameter || idx
                    }`}
                  item={child}
                  depth={depth + 1}
                  onNavigate={onNavigate}
                  currentPath={currentPath}
                  userRole={userRole}
                />
              ))}
        </div>
      </div>
    );
  }

  const isActive = currentPath === item.href;
  const handleClick = (e) => {
    e.preventDefault();
    if (onNavigate) onNavigate(item.href);
  };

  return (
    <button
      key={item.id}
      onClick={handleClick}
      className={`group flex items-center px-2 py-2 text-sm font-medium rounded-md transition-all duration-200 relative w-full text-left 
        ${isActive
          ? "bg-gradient-to-r from-blue-500/10 to-blue-600/20 dark:from-blue-500/20 dark:to-blue-700/30 text-blue-700 dark:text-blue-300 border-l-4 border-blue-500 shadow-md shadow-blue-500/10"
          : "text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white hover:border-l-2 hover:border-blue-400/50"
        } border-l-4 border-transparent`}
      title={isCollapsed ? item.name : ""}
    >
      {!isCollapsed && <Indent depth={depth} />}
      {item.icon && (
        <item.icon
          className={`flex-shrink-0 h-5 w-5 ${isCollapsed ? "mx-auto" : "mr-3"
            }`}
          aria-hidden="true"
        />
      )}
      {!isCollapsed && (
        <span className="transition-opacity duration-300 truncate">
          {item.name}
        </span>
      )}

      {isCollapsed && (
        <div className="absolute left-full ml-2 px-2 py-1 bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white text-sm rounded-md opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap z-50">
          {item.name}
        </div>
      )}
    </button>
  );
};

export default function Sidebar({
  toolName = null,
  navigation,
  onNavigate,
  currentPath,
  userRole = [],
  addTeam = false,
  teams = [],
  showVersionsFooter = false,
  version,
  onTeamSelect = () => { },
  onAddTeam = () => { },
  isMobileNavOpen = false,
  onCloseMobileNav = () => { },
}) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [addTeamOpen, setAddTeamOpen] = useState(false);
  const { realm, setRealm } = useRealm();
  const addTeamRef = useRef(null);
  const toggleSidebar = () => setIsCollapsed(!isCollapsed);
  const showBackButton = window.location.pathname !== "/cybersio";

  const handleNavigate = (href) => {
    onCloseMobileNav?.();
    onNavigate?.(href);
  };

  const handleTeamSelect = (team) => {
    onCloseMobileNav?.();
    onTeamSelect?.(team);
  };

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(max-width: 767px)");
    const apply = () => {
      if (mq.matches) setIsCollapsed(false);
    };
    apply();
    if (mq.addEventListener) {
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
    mq.addListener(apply);
    return () => mq.removeListener(apply);
  }, []);

  useEffect(() => {
    if (!addTeamOpen) return;
    const handleClickOutside = (e) => {
      if (addTeamRef.current && !addTeamRef.current.contains(e.target)) {
        setAddTeamOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [addTeamOpen]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (!/^\d$/.test(e.key)) return;
      const idx = parseInt(e.key, 10) - 1;
      if (!Array.isArray(teams) || idx < 0 || idx >= teams.length) return;
      e.preventDefault();
      handleTeamSelect(teams[idx]);
      setAddTeamOpen(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [teams, onTeamSelect, onCloseMobileNav]);

  return (
    <div
      className={[
        "rp-drawer flex flex-col h-full bg-gray-50 dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800",
        isMobileNavOpen ? "rp-drawer-open" : "",
        isCollapsed ? "rp-sidebar-collapsed" : "rp-sidebar",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {/* Header */}
      {toolName && (
        <div className={`flex items-center h-16 bg-gray-100 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 transition-all duration-300 ${isCollapsed ? "justify-center px-2" : "justify-between px-4"
          }`}>
          <div className={`flex items-center gap-2 ${isCollapsed ? "flex-col" : ""}`}>
            {!isCollapsed && showBackButton && (
              <button
                onClick={() => handleNavigate("/cybersio")}
                className="p-2 rounded-md hover:bg-gray-200 dark:hover:bg-gray-700 transition"
                title="Back to CyberSio"
              >
                <ArrowLeft className="h-5 w-5 text-gray-700 dark:text-gray-300" />
              </button>
            )}

            <button
              onClick={toggleSidebar}
              className="flex items-center justify-center focus:outline-none rounded-full transition-all"
              title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <div className="relative">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 p-1">
                  <div className="w-full h-full rounded-full bg-white dark:bg-gray-900 flex items-center justify-center overflow-hidden">
                    <img
                      src={logoImage}
                      alt="Logo"
                      className="w-6 h-6 object-cover transition-transform duration-300"
                    />
                  </div>
                </div>
              </div>

              {!isCollapsed && (
                <div className="ml-3 overflow-hidden">
                  <span className="text-xl font-bold text-gray-900 dark:text-white transition-all duration-300 block animate-fadeInRight">
                    {toolName}
                  </span>
                </div>
              )}
            </button>
          </div>

          {addTeam && !isCollapsed && (
            <div className="relative ml-2" ref={addTeamRef}>
              <button
                onClick={() => setAddTeamOpen((v) => !v)}
                title={addTeamOpen ? "Hide team panel" : "Show team panel"}
                className="flex items-center justify-center focus:outline-none"
              >
                <ChevronsUpDown className="h-5 w-5 text-gray-800 dark:text-white" />
              </button>
              {addTeamOpen && (
                <div className="absolute top-0 left-full ml-2 z-50 w-72 bg-white dark:bg-gray-900 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700">
                  <div className="px-4 py-3 text-sm font-semibold text-gray-700 dark:text-gray-200 border-b border-gray-200 dark:border-gray-700">
                    Organizations
                  </div>
                  <div className="max-h-72 overflow-y-auto">
                    {(teams || []).map((team, idx) => {
                      const KeyIcon = team?.icon;
                      const Shortcut = team?.shortcut;
                      const serialNumber = idx + 1;
                      return (
                        <button
                          key={team?.name || idx}
                          className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-100 dark:hover:bg-gray-800 transition"
                          onClick={() => handleTeamSelect(team)}
                        >
                          {KeyIcon ? (
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-800 ring-1 ring-gray-200 dark:ring-gray-700">
                              <KeyIcon className="h-5 w-5 text-gray-700 dark:text-gray-200" />
                            </span>
                          ) : (
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-800 ring-1 ring-gray-200 dark:ring-gray-700">
                              <Command className="h-5 w-5 text-gray-700 dark:text-gray-200" />
                            </span>
                          )}
                          <span className="flex-1 text-gray-800 dark:text-gray-200 truncate">
                            {team?.name || "Unnamed team"}
                          </span>
                          {Shortcut && (
                            <div className="flex items-center gap-1">
                              <Shortcut className="h-3 w-3 text-gray-500 dark:text-gray-300" />
                              <span className="text-sm text-gray-500 dark:text-gray-300">
                                {serialNumber}
                              </span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <div className="border-t border-gray-200 dark:border-gray-700">
                    <button
                      className="w-full flex items-center gap-2 px-4 py-3 text-left text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition rounded-b-xl"
                      onClick={onAddTeam}
                    >
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-gray-300 dark:border-gray-700">
                        +
                      </span>
                      <span>Add Organization</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 min-h-0 px-2 py-4 space-y-1 overflow-y-auto pr-2 pb-8">
        {currentPath?.includes("/iam") && !isCollapsed && (
          <div className="mb-4">
            <RealmSelector
              realm={realm}
              setRealm={setRealm}
              onNavigate={handleNavigate}
            />
          </div>
        )}

        {navigation.map((item) => {
          const hasAccess =
            !item.roles ||
            item.roles.length === 0 ||
            item?.roles?.some((role) => userRole.includes(role));

          return (
            hasAccess && (
              <SidebarItem
                key={item.id || item.keyparameter}
                item={item}
                depth={0}
                isCollapsed={isCollapsed}
                onNavigate={handleNavigate}
                currentPath={currentPath}
                userRole={userRole}
              />
            )
          );
        })}
      </nav>

      {/* Versions footer */}
      {
        showVersionsFooter && (
          <div className="px-3 py-2 border-t border-gray-200 dark:border-gray-700 flex justify-center">
            <span className="text-[11px] font-medium tracking-wide text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded-md">
              {typeof version === "string"
                ? `Version ${version}`
                : Object.entries(version)
                  .map(([product, v]) => `${product} v${v}`)
                  .join(" | ")}
            </span>
          </div>
        )
      }



      <style>{`
        @keyframes fadeInRight {
          from { opacity: 0; transform: translateX(-10px); }
          to { opacity: 1; transform: translateX(0); }
        }
        .animate-fadeInRight {
          animation: fadeInRight 0.3s ease-out;
        }
      `}</style>
    </div>
  );
}
