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
  // confirm navigating back in browser history, accounting for the sentinel entry.
  confirmBack: (fallbackAction: () => void, opts?: ConfirmOptions) => void;
};

const UnsavedContext = createContext<UnsavedContextType>({
  isDirty: false,
  setIsDirty: () => { },
  confirmNavigation: () => { },
  confirmBack: () => { },
});

export const UnsavedProvider = ({ children }: { children: React.ReactNode }) => {
  const [isDirty, setIsDirty] = useState(false);
  const isDirtyRef = useRef(false);
  const guardPushedRef = useRef(false);
  const skipNextPopStateRef = useRef(false);
  const pathname = usePathname();

  // dialog state
  const [open, setOpen] = useState(false);
  const nextActionRef = useRef<(() => void) | null>(null);
  const optionsRef = useRef<ConfirmOptions>({});
  const [dialogOptions, setDialogOptions] = useState<ConfirmOptions>({});

  // Auto-reset dirty state whenever the route changes.
  // This prevents stale dirty state from a previous page triggering
  // the warning on a freshly navigated-to page.
  useEffect(() => {
    isDirtyRef.current = false;
    guardPushedRef.current = false;
    skipNextPopStateRef.current = false;
    setIsDirty(false);
    optionsRef.current = {};
    setDialogOptions({});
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

    const mergedOptions: ConfirmOptions = {
      title: optionsRef.current.title || opts?.title || "Unsaved Changes",
      description:
        optionsRef.current.description ||
        opts?.description ||
        "You have unsaved changes. Do you want to leave without saving?",
      onSave: optionsRef.current.onSave || opts?.onSave,
      confirmLabel: optionsRef.current.confirmLabel || opts?.confirmLabel,
      cancelLabel:
        optionsRef.current.cancelLabel !== undefined
          ? optionsRef.current.cancelLabel
          : opts?.cancelLabel,
    };

    setDialogOptions(mergedOptions);
    setOpen(true);
  }, []);

  const confirmBack = useCallback(
    (fallbackAction: () => void, opts?: ConfirmOptions) => {
      confirmNavigation(() => {
        if (
          typeof window !== "undefined" &&
          (window.history.state as Record<string, unknown> | null)?.__unsavedGuard
        ) {
          skipNextPopStateRef.current = true;
          guardPushedRef.current = false;
          window.history.go(-2);
          return;
        }
        fallbackAction();
      }, opts);
    },
    [confirmNavigation]
  );

  const handleConfirm = useCallback(() => {
    // user chose to discard & proceed
    isDirtyRef.current = false;
    guardPushedRef.current = false;
    setIsDirty(false); // clear dirty state
    optionsRef.current = {}; // clear options
    setDialogOptions({});
    setOpen(false);
    const action = nextActionRef.current;
    nextActionRef.current = null;
    if (action) action();
  }, []);

  const contextValue = useMemo(
    () => ({ isDirty, setIsDirty: setIsDirtyWithOpts, confirmNavigation, confirmBack }),
    [isDirty, setIsDirtyWithOpts, confirmNavigation, confirmBack]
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

  // Keep a history sentinel entry while dirty so browser Back/Forward triggers our in-app modal
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isDirty && !guardPushedRef.current) {
      window.history.pushState(
        { ...(window.history.state || {}), __unsavedGuard: true },
        "",
        window.location.href
      );
      guardPushedRef.current = true;
    } else if (!isDirty && guardPushedRef.current) {
      guardPushedRef.current = false;
      const currentState = window.history.state as Record<string, unknown> | null;
      if (currentState?.__unsavedGuard) {
        const nextState = { ...currentState };
        delete nextState.__unsavedGuard;
        window.history.replaceState(nextState, "", window.location.href);
      }
    }
  }, [isDirty]);

  useEffect(() => {
    const handlePopState = () => {
      if (skipNextPopStateRef.current) {
        skipNextPopStateRef.current = false;
        return;
      }
      if (!isDirtyRef.current) {
        guardPushedRef.current = false;
        return;
      }
      // Restore sentinel immediately to keep user on the page while dialog is shown
      window.history.pushState(
        { ...(window.history.state || {}), __unsavedGuard: true },
        "",
        window.location.href
      );
      guardPushedRef.current = true;
      confirmNavigation(() => {
        skipNextPopStateRef.current = true;
        guardPushedRef.current = false;
        window.history.go(-2);
      });
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [confirmNavigation]);

  return (
    <UnsavedContext.Provider value={contextValue}>
      {children}
      {/* Dialog mounted globally so it can be triggered from anywhere */}
      <UnsavedChangesDialog
        open={open}
        setOpen={setOpen}
        onConfirm={handleConfirm}
        onSave={dialogOptions.onSave}
        title={dialogOptions.title}
        description={dialogOptions.description}
        confirmLabel={dialogOptions.confirmLabel}
        cancelLabel={dialogOptions.cancelLabel}
      />
    </UnsavedContext.Provider>
  );
};

export const useUnsaved = () => useContext(UnsavedContext);
