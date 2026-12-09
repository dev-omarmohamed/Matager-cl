"use client";

import { useEffect, useRef } from "react";

export interface KeyboardWedgeOptions {
  enabled: boolean;
  onScan: (rawCode: string) => void;
  terminator?: "ENTER" | "TAB" | "BOTH";
  maxCharIntervalMs?: number;
  minLength?: number;
  duplicateCooldownMs?: number;
}

/**
 * Centralized USB / Bluetooth HID Keyboard-Wedge Barcode Scanner Hook.
 *
 * Detects rapid scanner bursts terminated by Enter or Tab without interfering
 * with ordinary typing in inputs, textareas, selects, or contentEditable regions.
 */
export function useKeyboardWedgeScanner({
  enabled,
  onScan,
  terminator = "ENTER",
  maxCharIntervalMs = 80,
  minLength = 4,
  duplicateCooldownMs = 350,
}: KeyboardWedgeOptions) {
  const bufferRef = useRef("");
  const lastKeyTimeRef = useRef(0);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const now = Date.now();
      const isTerminator =
        (terminator === "ENTER" && e.key === "Enter") ||
        (terminator === "TAB" && e.key === "Tab") ||
        (terminator === "BOTH" && (e.key === "Enter" || e.key === "Tab"));

      if (isTerminator) {
        const code = bufferRef.current.trim();
        bufferRef.current = "";
        if (code.length >= minLength && now - lastKeyTimeRef.current <= maxCharIntervalMs * 2) {
          e.preventDefault();
          if (
            lastScanRef.current.code === code &&
            now - lastScanRef.current.at < duplicateCooldownMs
          ) {
            return;
          }
          lastScanRef.current = { code, at: now };
          onScanRef.current(code);
        }
        return;
      }

      if (e.key.length === 1) {
        if (now - lastKeyTimeRef.current > maxCharIntervalMs) {
          bufferRef.current = "";
        }
        bufferRef.current += e.key;
        lastKeyTimeRef.current = now;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled, terminator, maxCharIntervalMs, minLength, duplicateCooldownMs]);
}
