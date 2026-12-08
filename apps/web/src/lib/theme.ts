"use client";

import { useSyncExternalStore } from "react";
import { THEME_STORAGE_KEY } from "./theme-script";

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

const isDarkNow = () => document.documentElement.classList.contains("dark");
const darkByDefault = () => true;

/** Le thème affiché, suivi en direct (classe `dark` de <html>). */
export function useIsDark(): boolean {
  return useSyncExternalStore(subscribe, isDarkNow, darkByDefault);
}

/** Change de thème et retient le choix. */
export function setTheme(dark: boolean): void {
  document.documentElement.classList.toggle("dark", dark);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light");
  } catch {
    // Stockage bloqué (navigation privée stricte) : le thème vaut pour cette page seulement.
  }
}
