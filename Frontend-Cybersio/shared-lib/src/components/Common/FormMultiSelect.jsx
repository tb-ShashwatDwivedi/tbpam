import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, Check, X, Search, Loader2 } from "lucide-react";
import { api, getBackendAPI } from "../../tb-shared";

const FormMultiSelect = React.forwardRef(
  (
    {
      label,
      options = [],
      value = [],
      onChange,
      placeholder = "Select",
      disabled = false,
      searchable = false,
      infiniteScroll = false,
      onLoadMore,
      hasMore = false,
      loading = false,
      onSearch,
      size = "md",
      maxDisplay = 3,
      className = "",
      required = false,
      isRequired = false,
      error,
      setIsDropdownOpen=()=>{}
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

    const toggle = (option) => {
      if (disabled) return;
      const exists = value.some((v) => v.value === option.value);
      onChange(
        exists
          ? value.filter((v) => v.value !== option.value)
          : [...value, option]
      );
    };

    /** ✅ INFINITE SCROLL – FORCE LOAD EVEN ON SMALL SCROLL */
    useEffect(() => {
      console.log(open, infiniteScroll)
      if (!open || !infiniteScroll) return;
      console.log(scrollRef.current, sentinelRef.current)
      if (!scrollRef.current || !sentinelRef.current) return;
      console.log(hasMore, loading)
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting && hasMore && !loading) {
            console.log("asjdklajs")
            onLoadMore();
          }
        },
        {
          root: scrollRef.current,
          rootMargin: "10px",
        }
      );

      observer.observe(sentinelRef.current);
      return () => observer.disconnect();
    }, [open, hasMore, loading]);

    /** Outside click close */
    useEffect(() => {
      const handler = (e) => {
        if (
          !triggerRef.current?.contains(e.target) &&
          !dropdownRef.current?.contains(e.target)
        ) {
          setOpen(false);
          setIsDropdownOpen(false)
          setSearch("");
        }
      };
      document.addEventListener("mousedown", handler);
      return () => document.removeEventListener("mousedown", handler);
    }, []);

    /** Server search */
    useEffect(() => {
      if (onSearch) onSearch(search);
    }, [search]);

    return (
      <div ref={ref} className="w-full space-y-2">
        <div className="flex gap-2">
          {label && (
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
              {label}
              {(required || isRequired) && (
                <span className="text-red-500 ml-1">*</span>
              )}
            </label>
          )}
          {error && <p className="text-sm font-medium text-red-500">{error}</p>}
        </div>

        <div className="relative">
          <div
            ref={triggerRef}
            onClick={() => {
              if (!disabled) {
                setOpen((prev) => {
                  const newValue = !prev;
                  setIsDropdownOpen(newValue);
                  return newValue;
                });
              }
            }}
            className={`border rounded-xl cursor-pointer pr-12 flex flex-wrap items-center gap-1 ${sizeClasses[size]} ${className} dark:bg-gray-900`}
          >
            {value.length === 0 ? (
              <span className="text-gray-500">{placeholder}</span>
            ) : (
              <>
                {value.slice(0, maxDisplay).map((o) => (
                  <span
                    key={o.value}
                    className="text-gray-600 bg-blue-100 dark:text-blue-700 dark:bg-blue-200 px-2 py-0.5 rounded text-sm font-medium flex items-center gap-1"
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
                  <span className="text-gray-600 bg-blue-100 dark:text-blue-700 dark:bg-blue-200 px-2 py-0.5 rounded text-sm font-medium">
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
              className="absolute z-50 w-full mt-2 bg-white dark:bg-gray-800 border rounded-xl shadow-lg"
            >
              {searchable && (
                <div className="p-2 border-b">
                  <div className="relative">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-gray-400" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 border rounded-md text-sm dark:text-white dark:bg-gray-800"
                      placeholder="Search..."
                    />
                  </div>
                </div>
              )}

              {/* 🔥 FIXED SCROLL CONTAINER */}
              <div ref={scrollRef} className="max-h-[260px] overflow-y-auto">
                {options.map((opt) => {
                  const selected = value.some((v) => v.value === opt.value);
                  return (
                    <div
                      key={opt.value}
                      onClick={() => toggle(opt)}
                      className="px-4 py-3 flex items-center gap-3 hover:bg-gray-50 hover:dark:bg-gray-700 cursor-pointer"
                    >
                      <div
                        className={`w-4 h-4 border rounded ${selected ? "bg-blue-600" : ""
                          }`}
                      >
                        {selected && <Check className="h-3 w-3 text-white" />}
                      </div>
                      <span>{opt.label}</span>
                    </div>
                  );
                })}

                {infiniteScroll && (
                  <div ref={sentinelRef} className="py-3 flex justify-center">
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

export const MultiSelectWithApiSearch = React.forwardRef(
  (
    {
      label,
      apiUrl,
      value = [],
      onChange,
      placeholder = "Select options",
      size = "md",
      maxDisplay = 3,
      error,
      helpText,
      required = false,
      disabled = false,
      debounce = 300,
      optionLabel = "label",
      optionValue = "value",
      ...props
    },
    ref
  ) => {
    const [open, setOpen] = React.useState(false);
    const [search, setSearch] = React.useState("");
    const [options, setOptions] = React.useState([]);
    const [loading, setLoading] = React.useState(false);
    const [debouncedSearch, setDebouncedSearch] = React.useState("");

    const triggerRef = React.useRef(null);
    const dropdownRef = React.useRef(null);

    const sizeClasses = {
      sm: "px-3 py-2 text-sm min-h-[36px]",
      md: "px-4 py-2.5 text-base min-h-[44px]",
      lg: "px-4 py-3 text-lg min-h-[52px]",
    };

    // Debounce search
    React.useEffect(() => {
      const timer = setTimeout(() => {
        setDebouncedSearch(search);
      }, debounce);
      return () => clearTimeout(timer);
    }, [search, debounce]);

    // Fetch options
    React.useEffect(() => {
      const fetchOptions = async () => {
        if (!apiUrl) return;
        setLoading(true);
        const backendUrl = await getBackendAPI()
        try {
          const url = debouncedSearch ? `${apiUrl}?search=${encodeURIComponent(debouncedSearch)}` : apiUrl;
          const response = await api.get(backendUrl+url);
          const res = response?.data?.data;
          console.log("res" , res);
          
          const mappedOptions = res.map(item => ({
            label: item[optionLabel],
            value: item[optionValue]
          }));
          setOptions(mappedOptions);
        } catch (error) {
          console.error("Error fetching options:", error);
          setOptions([]);
        } finally {
          setLoading(false);
        }
      };
      fetchOptions();
    }, [apiUrl, debouncedSearch, optionLabel, optionValue]);

    const toggle = (option) => {
      if (disabled) return;
      const exists = value.some((v) => v.value === option.value);
      onChange(
        exists
          ? value.filter((v) => v.value !== option.value)
          : [...value, option]
      );
    };

    // Outside click close
    React.useEffect(() => {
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

    return (
      <div ref={ref} className="w-full space-y-2">
        <div className="flex gap-2">
          {label && (
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
              {label}
              {required && (
                <span className="text-red-500 ml-1">*</span>
              )}
            </label>
          )}
          {error && <p className="text-sm font-medium text-red-500">{error}</p>}
        </div>

        <div className="relative">
          <div
            ref={triggerRef}
            onClick={() => !disabled && setOpen((p) => !p)}
            className={`border rounded-xl cursor-pointer pr-12 flex flex-wrap items-center gap-1 ${sizeClasses[size]} dark:bg-gray-900`}
          >
            {value.length === 0 ? (
              <span className="text-gray-500">{placeholder}</span>
            ) : (
              <>
                {value.slice(0, maxDisplay).map((o) => (
                  <span
                    key={o.value}
                    className="text-gray-600 bg-blue-100 dark:text-blue-700 dark:bg-blue-200 px-2 py-0.5 rounded text-sm font-medium flex items-center gap-1"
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
                  <span className="text-gray-600 bg-blue-100 dark:text-blue-700 dark:bg-blue-200 px-2 py-0.5 rounded text-sm font-medium">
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
              className="absolute z-50 w-full mt-2 bg-white dark:bg-gray-800 border rounded-xl shadow-lg"
            >
              <div className="p-2 border-b">
                <div className="relative">
                  <Search className="absolute left-2 top-2.5 h-4 w-4 text-gray-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 border rounded-md text-sm dark:text-white dark:bg-gray-800"
                    placeholder="Search..."
                  />
                </div>
              </div>

              <div className="max-h-[260px] overflow-y-auto">
                {loading ? (
                  <div className="py-3 flex justify-center">
                    <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                  </div>
                ) : options.length === 0 ? (
                  <div className="py-3 text-center text-gray-500">No options found</div>
                ) : (
                  options.map((opt) => {
                    const selected = value.some((v) => v.value === opt.value);
                    return (
                      <div
                        key={opt.value}
                        onClick={() => toggle(opt)}
                        className="px-4 py-3 flex items-center gap-3 hover:bg-gray-50 hover:dark:bg-gray-700 cursor-pointer"
                      >
                        <div
                          className={`w-4 h-4 border rounded ${selected ? "bg-blue-600" : ""
                            }`}
                        >
                          {selected && <Check className="h-3 w-3 text-white" />}
                        </div>
                        <span>{opt.label}</span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
        {helpText && (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {helpText}
          </p>
        )}
      </div>
    );
  }
);

export default FormMultiSelect;