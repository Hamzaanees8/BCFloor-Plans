"use client";

import UnsavedChangesDialog from "@/components/UnsavedChangesDialog";
import { usePathname } from "next/navigation";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

type ConfirmOptions = {
  title?: string;
  description?: string;
  onSave?: () => Promise<void>;
  confirmLabel?: string;
  cancelLabel?: string;
};

type UnsavedContextType = {
  isDirty: boolean;
  setIsDirty: (v: boolean, opts?: ConfirmOptions) => void;
  // ask to confirm before running action. If not dirty, runs immediately.
  confirmNavigation: (action: () => void, opts?: ConfirmOptions) => void;
};

const UnsavedContext = createContext<UnsavedContextType>({
  isDirty: false,
  setIsDirty: () => { },
  confirmNavigation: () => { },
});

export const UnsavedProvider = ({ children }: { children: React.ReactNode }) => {
  const [isDirty, setIsDirty] = useState(false);
  const isDirtyRef = useRef(false);
  const pathname = usePathname();

  // dialog state
  const [open, setOpen] = useState(false);
  const nextActionRef = useRef<(() => void) | null>(null);
  const optionsRef = useRef<ConfirmOptions>({});

  // Auto-reset dirty state whenever the route changes.
  // This prevents stale dirty state from a previous page triggering
  // the warning on a freshly navigated-to page.
  useEffect(() => {
    isDirtyRef.current = false;
    setIsDirty(false);
    optionsRef.current = {};
    setOpen(false);
    nextActionRef.current = null;
  }, [pathname]);

  const setIsDirtyWithOpts = useCallback((v: boolean, opts?: ConfirmOptions) => {
    isDirtyRef.current = v;
    setIsDirty(v);
    if (v && opts) {
      optionsRef.current = opts;
    } else if (!v) {
      optionsRef.current = {};
    }
  }, []);

  // Called by components who want navigation confirmation
  const confirmNavigation = useCallback((action: () => void, opts?: ConfirmOptions) => {
    if (!isDirtyRef.current) {
      action();
      return;
    }

    nextActionRef.current = action;

    const finalTitle = optionsRef.current.title || opts?.title || "Unsaved Changes";
    const finalDescription = optionsRef.current.description || opts?.description || "You have unsaved changes. Do you want to leave without saving?";
    const finalOnSave = optionsRef.current.onSave || opts?.onSave;
    const finalConfirmLabel = optionsRef.current.confirmLabel || opts?.confirmLabel;
    const finalCancelLabel = optionsRef.current.cancelLabel !== undefined ? optionsRef.current.cancelLabel : opts?.cancelLabel;

    optionsRef.current = {
      title: finalTitle,
      description: finalDescription,
      onSave: finalOnSave,
      confirmLabel: finalConfirmLabel,
      cancelLabel: finalCancelLabel,
    };
    setOpen(true);
  }, []);

  const handleConfirm = useCallback(() => {
    // user chose to discard & proceed
    isDirtyRef.current = false;
    setIsDirty(false); // clear dirty state
    optionsRef.current = {}; // clear options
    setOpen(false);
    const action = nextActionRef.current;
    nextActionRef.current = null;
    if (action) action();
  }, []);

  const contextValue = useMemo(
    () => ({ isDirty, setIsDirty: setIsDirtyWithOpts, confirmNavigation }),
    [isDirty, setIsDirtyWithOpts, confirmNavigation]
  );

  useEffect(() => {
    const onBefore = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = ""; // required by some browsers
    };
    window.addEventListener("beforeunload", onBefore);
    return () => window.removeEventListener("beforeunload", onBefore);
  }, [isDirty]);

  return (
    <UnsavedContext.Provider value={contextValue}>
      {children}
      {/* Dialog mounted globally so it can be triggered from anywhere */}
      <UnsavedChangesDialog
        open={open}
        setOpen={setOpen}
        onConfirm={handleConfirm}
        onSave={optionsRef.current?.onSave}
        title={optionsRef.current?.title}
        description={optionsRef.current?.description}
        confirmLabel={optionsRef.current?.confirmLabel}
        cancelLabel={optionsRef.current?.cancelLabel}
      />
    </UnsavedContext.Provider>
  );
};

export const useUnsaved = () => useContext(UnsavedContext);
