"use client";
import type { ReactNode } from "react";
export function ThemeButton({ icon }: { icon: ReactNode }) {
  return <button className="icon-button theme-button" aria-label="Toggle color theme" title="Toggle color theme" onClick={() => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("bookden-theme", next);
  }}>{icon}</button>;
}
