import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, Check, X, Search, Loader2 } from "lucide-react";

const FormMultiSelect = React.forwardRef(
  (
    {
      label,
      options = [],
      value = [],
      onChange,
      placeholder = "Select",
      disabled = false,
      searchable = fzalse,
      infiniteScroll = false,
      onLoadMore,
      hasMore = false,
      loading = false,
      onSearch,
      size = "md",
      maxDisplay = 3,
      className = "",
    },
    ref
  ) => {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");

    const triggerRef = useRef(null);
    const dropdownRef = useRef(null);
    const scrollRef = useRef(null);
    const sentinelRef = useRef(null);

    const sizeClasses = {
      sm: "px-3 py-2 text-sm min-h-[36px]",
      md: "px-4 py-2.5 text-base min-h-[44px]",
      lg: "px-4 py-3 text-lg min-h-[52px]",
    };

    /** 🔥 IMPORTANT
     * NO CLIENT SIDE FILTERING
     * Infinite scroll + search MUST be server-side
     */
    const visibleOptions = options;

    const toggle = (option) => {
      if (disabled) return;
      const exists = value.some((v) => v.value === option.value);
      onChange(
        exists
          ? value.filter((v) => v.value !== option.value)
          : [...value, option]
      );
    };

    /** ✅ HARD-FIXED INTERSECTION OBSERVER */
    useEffect(() => {
      if (!open || !infiniteScroll) return;
      if (!scrollRef.current || !sentinelRef.current) return;

      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting && hasMore && !loading) {
            onLoadMore();
          }
        },
        {
          root: scrollRef.current,
          rootMargin: "120px",
        }
      );

      observer.observe(sentinelRef.current);
      return () => observer.disconnect();
    }, [open, infiniteScroll, hasMore, loading]);

    /** Close dropdown on outside click */
    useEffect(() => {
      const handler = (e) => {
        if (
          !triggerRef.current?.contains(e.target) &&
          !dropdownRef.current?.contains(e.target)
        ) {
          setOpen(false);
          setSearch("");
        }
      };
      document.addEventListener("mousedown", handler);
      return () => document.removeEventListener("mousedown", handler);
    }, []);

    /** Server-side search */
    useEffect(() => {
      if (onSearch) onSearch(search);
    }, [search]);

    return (
      <div ref={ref} className="w-full space-y-2">
        {label && <label className="text-sm font-medium">{label}</label>}

        <div className="relative">
          {/* Trigger */}
          <div
            ref={triggerRef}
            onClick={() => !disabled && setOpen((p) => !p)}
            className={`border rounded-xl cursor-pointer pr-12 flex flex-wrap items-center gap-1 ${sizeClasses[size]} ${className}`}
          >
            {value.length === 0 ? (
              <span className="text-gray-500">{placeholder}</span>
            ) : (
              <>
                {value.slice(0, maxDisplay).map((o) => (
                  <span
                    key={o.value}
                    className="bg-blue-100 px-2 py-0.5 rounded text-sm flex items-center gap-1"
                  >
                    {o.label}
                    <X
                      className="h-3 w-3 cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggle(o);
                      }}
                    />
                  </span>
                ))}
                {value.length > maxDisplay && (
                  <span className="bg-blue-100 px-2 py-0.5 rounded text-sm">
                    +{value.length - maxDisplay}
                  </span>
                )}
              </>
            )}
          </div>

          <ChevronDown className="absolute right-3 top-3 h-5 w-5 text-gray-400" />

          {open && (
            <div
              ref={dropdownRef}
              className="absolute z-50 w-full mt-2 bg-white border rounded-xl shadow-lg"
            >
              {searchable && (
                <div className="p-2 border-b">
                  <div className="relative">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-gray-400" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 border rounded-md text-sm dark:bg-gray"
                      placeholder="Search..."
                    />
                  </div>
                </div>
              )}

              {/* SCROLL CONTAINER */}
              <div
                ref={scrollRef}
                className="max-h-300 overflow-auto"
              >
                {visibleOptions.map((opt) => {
                  const selected = value.some((v) => v.value === opt.value);
                  return (
                    <div
                      key={opt.value}
                      onClick={() => toggle(opt)}
                      className="px-4 py-3 flex items-center gap-3 hover:bg-gray-50 cursor-pointer"
                    >
                      <div
                        className={`w-4 h-4 border rounded ${
                          selected ? "bg-blue-600" : ""
                        }`}
                      >
                        {selected && (
                          <Check className="h-3 w-3 text-white" />
                        )}
                      </div>
                      <span>{opt.label}pawan</span>
                    </div>
                  );
                })}

                {/* SENTINEL */}
                {infiniteScroll && (
                  <div
                    ref={sentinelRef}
                    className="py-4 flex justify-center min-h-[40px]"
                  >
                    {loading && (
                      <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                    )}
                    {!hasMore && !loading && (
                      <span className="text-xs text-gray-400">
                        No more results
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
);

export default FormMultiSelect;
