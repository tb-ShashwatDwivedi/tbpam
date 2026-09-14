import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Portal-based row action menu for DataTable rows.
 * Renders above the table scroll container so options are never clipped.
 */
export default function RowActionMenu({
  open = false,
  onClose,
  trigger,
  children,
  menuClassName = "w-36",
  align = "right",
  menuRootAttribute = "data-row-action-menu-root",
}) {
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const [menuStyle, setMenuStyle] = useState({});

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl || !open) return;

    const rect = triggerEl.getBoundingClientRect();
    const viewportHeight =
      window.innerHeight || document.documentElement.clientHeight || 0;
    const viewportWidth =
      window.innerWidth || document.documentElement.clientWidth || 0;
    const menuEl = menuRef.current;
    const menuHeight = menuEl?.offsetHeight || 120;
    const menuWidth = menuEl?.offsetWidth || 144;

    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUp = spaceBelow < menuHeight + 8 && spaceAbove > spaceBelow;

    let top = openUp ? rect.top - menuHeight - 4 : rect.bottom + 4;
    let left = align === "right" ? rect.right - menuWidth : rect.left;

    left = Math.max(8, Math.min(left, viewportWidth - menuWidth - 8));
    top = Math.max(8, Math.min(top, viewportHeight - menuHeight - 8));

    setMenuStyle({
      position: "fixed",
      top,
      left,
      zIndex: 9999,
    });
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const frameId = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(frameId);
  }, [open, updatePosition, children]);

  useEffect(() => {
    if (!open) return;

    const handleViewportChange = () => updatePosition();
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);
    return () => {
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event) {
      const inTrigger = triggerRef.current?.contains(event.target);
      const inMenu = menuRef.current?.contains(event.target);
      if (!inTrigger && !inMenu) {
        onClose?.();
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open, onClose]);

  const rootAttr = { [menuRootAttribute]: true };

  return (
    <>
      <div ref={triggerRef} className="relative inline-flex" {...rootAttr}>
        {trigger}
      </div>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={menuStyle}
            className={`bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg ${menuClassName}`}
            {...rootAttr}
          >
            {children}
          </div>,
          document.body
        )}
    </>
  );
}
