import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Search } from "lucide-react";
import api from "../../helper/apiInterceptor";
import { getBackendAPI } from "../../config/getBackendAPI";

const TBIAM_REALM_KEY = "tbiam_realm";
const TBIAM_RECENT_REALMS_KEY = "tbiam_recent_realms";
const MAX_RECENT_REALMS = 4;

async function fetchRealmsList() {
  let base = localStorage.getItem("BACKEND_URL");
  if (!base) {
    const fromConfig = await getBackendAPI();
    base = fromConfig ? String(fromConfig).replace(/\/$/, "") : "";
  }
  if (!base) throw new Error("BACKEND_URL not configured");

  const url = `${base}/v1/tbiam/realms`;
  const res = await api.get(url);
  return Array.isArray(res?.data?.data) ? res.data.data : [];
}

function getRealmNameFromUrl() {
  try {
    return new URLSearchParams(window.location.search).get("realm");
  } catch {
    return null;
  }
}

function getStoredRealm(names) {
  try {
    const stored = localStorage.getItem(TBIAM_REALM_KEY);
    return stored && names?.includes(stored) ? stored : null;
  } catch {
    return null;
  }
}

function getRecentRealms() {
  try {
    const raw = localStorage.getItem(TBIAM_RECENT_REALMS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
  } catch {
    return [];
  }
}

function addRecentRealm(name) {
  if (!name) return;

  try {
    const recent = getRecentRealms().filter((realm) => realm !== name);
    recent.unshift(name);
    localStorage.setItem(
      TBIAM_RECENT_REALMS_KEY,
      JSON.stringify(recent.slice(0, MAX_RECENT_REALMS))
    );
  } catch {
    // Storage may be unavailable in privacy-restricted browser contexts.
  }
}

function getRealmValue(item) {
  return item?.name || item?.realm || "";
}

function getRealmLabel(item) {
  return item?.displayName || item?.name || item?.realm || "";
}

function matchesSearch(item, query) {
  if (!query) return true;

  const normalizedQuery = query.toLowerCase();
  return (
    getRealmValue(item).toLowerCase().includes(normalizedQuery) ||
    getRealmLabel(item).toLowerCase().includes(normalizedQuery)
  );
}

const createRealmButtonClass =
  "w-full flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded-md transition-all duration-200 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white border border-gray-200 dark:border-gray-600 hover:border-gray-300 dark:hover:border-gray-500";

export default function RealmSelector({ realm, setRealm, onNavigate }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [allRealms, setAllRealms] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [recentRealms, setRecentRealms] = useState(() => getRecentRealms());
  const [realmName, setRealmName] = useState(() => getRealmNameFromUrl());
  const containerRef = useRef(null);

  const trimmedSearch = searchTerm.trim();
  const showRecentBadges = !trimmedSearch;
  const filteredRealms = useMemo(
    () => allRealms.filter((item) => matchesSearch(item, trimmedSearch)),
    [allRealms, trimmedSearch]
  );

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const list = await fetchRealmsList();
        if (cancelled) return;

        setAllRealms(list);

        if (list.length > 0) {
          const names = list.map(getRealmValue).filter(Boolean);
          const fromUrl = realmName || getRealmNameFromUrl();
          const stored = getStoredRealm(names);
          const initialRealm =
            fromUrl ||
            stored ||
            names.find((name) => name === "demo") ||
            names.find((name) => name === "master") ||
            names[0];

          if (initialRealm) {
            setRealm(initialRealm);
            try {
              localStorage.setItem(TBIAM_REALM_KEY, initialRealm);
            } catch {
              // Storage may be unavailable in privacy-restricted contexts.
            }
          }
        }
      } catch {
        if (!cancelled) {
          setAllRealms([{ name: "demo", displayName: "demo" }]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [realmName, setRealm]);

  useEffect(() => {
    const handleLocationChange = () => {
      const nextRealmName = getRealmNameFromUrl();
      if (nextRealmName !== realmName) setRealmName(nextRealmName);
    };

    window.addEventListener("popstate", handleLocationChange);
    return () => window.removeEventListener("popstate", handleLocationChange);
  }, [realmName]);

  useEffect(() => {
    if (realmName && realmName !== realm) {
      setRealm(realmName);
      try {
        localStorage.setItem(TBIAM_REALM_KEY, realmName);
      } catch {
        // Storage may be unavailable in privacy-restricted contexts.
      }
    }
  }, [realmName, realm, setRealm]);

  useEffect(() => {
    if (!open) return undefined;

    const handleDocumentClick = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleDocumentClick);
    return () => document.removeEventListener("mousedown", handleDocumentClick);
  }, [open]);

  const handleSelectRealm = (name) => {
    if (!name) return;

    setRealm(name);
    addRecentRealm(name);
    setRecentRealms(getRecentRealms());
    try {
      localStorage.setItem(TBIAM_REALM_KEY, name);
    } catch {
      // Storage may be unavailable in privacy-restricted contexts.
    }

    setOpen(false);
    setSearchTerm("");
    window.location.href = `/iam/dashboard?realm=${encodeURIComponent(name)}`;
  };

  const handleCreateRealm = () => {
    setOpen(false);
    if (onNavigate) onNavigate("/iam/realm-settings/create-realm");
    else window.location.href = "/iam/realm-settings/create-realm";
  };

  const handleToggle = () => {
    setOpen((previousOpen) => {
      if (!previousOpen) setSearchTerm("");
      return !previousOpen;
    });
  };

  return (
    <div className="space-y-2" ref={containerRef}>
      <button
        type="button"
        onClick={handleToggle}
        disabled={loading && !open}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg border transition-all duration-200
          border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900
          text-gray-900 dark:text-white hover:border-gray-400 dark:hover:border-gray-500
          disabled:opacity-60 disabled:cursor-not-allowed"
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <span className="truncate font-medium">
          {loading && !realm ? "Loading realms..." : realm || "Select realm"}
        </span>
        <ChevronDown
          className={`h-4 w-4 flex-shrink-0 text-gray-500 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-lg overflow-hidden">
          <div className="p-2 border-b border-gray-200 dark:border-gray-700">
            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search realms"
                className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-gray-300 dark:border-gray-600
                  bg-white dark:bg-gray-800 text-gray-900 dark:text-white
                  placeholder:text-gray-400 dark:placeholder:text-gray-500
                  focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>
          </div>

          <div
            className="max-h-64 overflow-y-auto"
            role="listbox"
            aria-label="Realm list"
          >
            {loading ? (
              <div className="px-3 py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                Loading realms...
              </div>
            ) : filteredRealms.length === 0 ? (
              <div className="px-3 py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                {trimmedSearch
                  ? "No realms match your search."
                  : "No realms found."}
              </div>
            ) : (
              <ul>
                {filteredRealms.map((item) => {
                  const value = getRealmValue(item);
                  const label = getRealmLabel(item);
                  const isSelected = value === realm;
                  const isRecent =
                    showRecentBadges && recentRealms.includes(value);

                  return (
                    <li key={value}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => handleSelectRealm(value)}
                        className={`w-full flex items-center gap-2 px-3 py-2.5 text-left text-sm transition-colors
                          border-b border-gray-100 dark:border-gray-800 last:border-b-0
                          ${
                            isSelected
                              ? "bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300"
                              : "text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/60"
                          }`}
                      >
                        <span className="flex-shrink-0 w-4">
                          {isSelected && (
                            <Check className="h-4 w-4" aria-hidden="true" />
                          )}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block truncate font-medium">
                            {label}
                          </span>
                          {item?.displayName &&
                            item.displayName !== value && (
                              <span className="block truncate text-xs text-gray-500 dark:text-gray-400">
                                {value}
                              </span>
                            )}
                        </span>
                        {isRecent && (
                          <span className="flex-shrink-0 rounded-full border border-gray-300 dark:border-gray-500 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
                            Recent
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="p-2 border-t border-gray-200 dark:border-gray-700">
            <button
              type="button"
              onClick={handleCreateRealm}
              className={createRealmButtonClass}
            >
              <Plus className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
              <span>Create Realm</span>
            </button>
          </div>
        </div>
      )}

      {!open && (
        <button
          type="button"
          onClick={handleCreateRealm}
          className={createRealmButtonClass}
        >
          <Plus className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
          <span>Create Realm</span>
        </button>
      )}
    </div>
  );
}
