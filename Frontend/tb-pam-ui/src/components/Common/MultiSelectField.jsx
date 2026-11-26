import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, X, Search } from 'lucide-react';

const CHIP_LIMIT = 3;

/**
 * Searchable checkbox dropdown. The menu is portaled so the modal's
 * overflow scroll does not clip it.
 */
const MultiSelectField = ({
    label,
    options = [],
    value = [],
    onChange,
    placeholder = 'Select',
    disabled = false,
    loading = false,
    emptyText = 'No options available',
    onSearch = null,
}) => {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [box, setBox] = useState(null);

    const triggerRef = useRef(null);
    const dropdownRef = useRef(null);
    const onSearchRef = useRef(onSearch);
    onSearchRef.current = onSearch;

    const close = () => {
        setOpen(false);
        setSearch('');
    };

    const place = () => {
        const rect = triggerRef.current?.getBoundingClientRect();
        if (!rect) return;
        const gap = 4;
        const below = window.innerHeight - rect.bottom - gap;
        const above = rect.top - gap;
        const openUp = below < 180 && above > below;
        const maxHeight = Math.max(120, Math.min(280, openUp ? above : below));
        setBox({
            left: rect.left,
            width: rect.width,
            maxHeight,
            top: openUp ? rect.top - gap : rect.bottom + gap,
            openUp,
        });
    };

    useEffect(() => {
        if (!open) return undefined;
        place();
        const onScroll = (event) => {
            if (dropdownRef.current?.contains(event.target)) return;
            close();
        };
        window.addEventListener('scroll', onScroll, true);
        window.addEventListener('resize', close);
        return () => {
            window.removeEventListener('scroll', onScroll, true);
            window.removeEventListener('resize', close);
        };
    }, [open]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (
                triggerRef.current?.contains(event.target) ||
                dropdownRef.current?.contains(event.target)
            ) {
                return;
            }
            close();
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (!onSearchRef.current) return undefined;
        const timer = setTimeout(() => onSearchRef.current(search), 250);
        return () => clearTimeout(timer);
    }, [search]);

    const selected = Array.isArray(value) ? value : [];

    const visibleOptions = options.filter((option) => {
        if (onSearch) return true;
        if (!search.trim()) return true;
        const q = search.trim().toLowerCase();
        const label = String(option.label ?? '').toLowerCase();
        const code = String(option.code ?? '').toLowerCase();
        return label.includes(q) || code.includes(q);
    });

    const isSelected = (option) => selected.some((item) => String(item.value) === String(option.value));

    const toggle = (option) => {
        if (disabled) return;
        if (isSelected(option)) {
            onChange?.(selected.filter((item) => String(item.value) !== String(option.value)));
        } else {
            onChange?.([...selected, option]);
        }
    };

    const removeChip = (option, event) => {
        event.stopPropagation();
        if (disabled) return;
        onChange?.(selected.filter((item) => String(item.value) !== String(option.value)));
    };

    const shown = selected.slice(0, CHIP_LIMIT);
    const hiddenCount = selected.length - shown.length;

    const menu = open && box && createPortal(
        <div
            ref={dropdownRef}
            style={{
                position: 'fixed',
                left: box.left,
                width: box.width,
                maxHeight: box.maxHeight,
                top: box.top,
                transform: box.openUp ? 'translateY(-100%)' : undefined,
                zIndex: 200,
            }}
            className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl dark:border-gray-700 dark:bg-gray-800"
        >
            <div className="border-b border-gray-200 p-2 dark:border-gray-700">
                <div className="relative">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-gray-400" />
                    <input
                        autoFocus
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search..."
                        className="w-full rounded-md border border-gray-300 py-2 pl-8 pr-3 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
                    />
                </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
                {loading ? (
                    <div className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400">Loading…</div>
                ) : visibleOptions.length === 0 ? (
                    <div className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400">{emptyText}</div>
                ) : (
                    visibleOptions.map((option) => {
                        const checked = isSelected(option);
                        return (
                            <div
                                key={option.value}
                                onClick={() => toggle(option)}
                                className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-gray-50 dark:hover:bg-gray-700/40"
                            >
                                <span
                                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                        checked
                                            ? 'border-blue-600 bg-blue-600'
                                            : 'border-gray-300 dark:border-gray-600'
                                    }`}
                                >
                                    {checked && <Check className="h-3 w-3 text-white" />}
                                </span>
                                <span className="truncate text-sm text-gray-700 dark:text-gray-200">
                                    {option.label}
                                </span>
                            </div>
                        );
                    })
                )}
            </div>
        </div>,
        document.body
    );

    return (
        <div className="space-y-2">
            {label && (
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    {label}
                </label>
            )}

            <div className="relative">
                <div
                    ref={triggerRef}
                    role="button"
                    tabIndex={0}
                    onClick={() => !disabled && setOpen((prev) => !prev)}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            if (!disabled) setOpen((prev) => !prev);
                        }
                    }}
                    className={`flex min-h-[42px] w-full cursor-pointer flex-wrap items-center gap-1 rounded-xl border border-gray-300 bg-white px-4 py-2 pr-10 text-base text-gray-900 shadow-sm transition-colors hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white dark:hover:border-gray-600 ${
                        disabled ? 'cursor-not-allowed opacity-60' : ''
                    }`}
                >
                    {selected.length === 0 ? (
                        <span className="text-gray-500 dark:text-gray-400">{placeholder}</span>
                    ) : (
                        <>
                            {shown.map((option) => (
                                <span
                                    key={option.value}
                                    className="inline-flex max-w-full items-center gap-1 rounded bg-blue-100 px-2 py-0.5 text-sm text-blue-700 dark:bg-blue-500/20 dark:text-blue-200"
                                >
                                    <span className="truncate">{option.label}</span>
                                    <X
                                        className="h-3 w-3 shrink-0 cursor-pointer"
                                        onClick={(event) => removeChip(option, event)}
                                    />
                                </span>
                            ))}
                            {hiddenCount > 0 && (
                                <span className="text-sm text-gray-500 dark:text-gray-400">+{hiddenCount}</span>
                            )}
                        </>
                    )}
                </div>
                <ChevronDown className="pointer-events-none absolute right-3 top-3 h-5 w-5 text-gray-400" />
                {menu}
            </div>
        </div>
    );
};

export default MultiSelectField;
