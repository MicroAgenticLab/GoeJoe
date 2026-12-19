"use client";
import { useEffect, useState } from "react";
import {
  Bookmark,
  Compass,
  Database,
  Fingerprint,
  GitCompareArrows,
  Layers3,
  Moon,
  Sun,
} from "lucide-react";

const destinations = [
  { key: "explore", label: "Explore", short: "Explore", icon: Compass },
  {
    key: "discover",
    label: "Discover Opportunities",
    short: "Discover",
    icon: Fingerprint,
  },
  {
    key: "compare",
    label: "Compare",
    short: "Compare",
    icon: GitCompareArrows,
  },
  { key: "saved", label: "Saved locations", short: "Saved", icon: Bookmark },
  { key: "about", label: "About the data", short: "Data", icon: Database },
] as const;
export type Destination = (typeof destinations)[number]["key"];

export function useWorkspaceTheme() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    try {
      setDark(localStorage.getItem("geointel:theme") === "dark");
    } catch {}
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  function toggleTheme() {
    setDark(!dark);
    try {
      localStorage.setItem("geointel:theme", dark ? "light" : "dark");
    } catch {}
  }
  return { dark, toggleTheme };
}

export default function WorkspaceHeader({
  city,
  active,
  onNavigate,
  compareCount,
  dark,
  toggleTheme,
}: {
  city: string;
  active: Destination;
  onNavigate: (destination: Destination) => void;
  compareCount: number;
  dark: boolean;
  toggleTheme: () => void;
}) {
  return (
    <header className="workspace-header">
      <div className="brand">
        <span className="brand-icon">
          <Layers3 size={23} strokeWidth={2.2} />
        </span>
        Geo<span>Jeo</span>
      </div>
      <nav aria-label="Primary">
        {destinations.map(({ key, label, short, icon: Icon }) => (
          <button
            key={key}
            className={active === key ? "active" : undefined}
            aria-label={label}
            aria-current={active === key ? "page" : undefined}
            onClick={() => onNavigate(key)}
          >
            <Icon size={16} />
            <span className="nav-full">{label}</span>
            <span className="nav-short">{short}</span>
            {key === "compare" && compareCount > 0 && <b>{compareCount}</b>}
          </button>
        ))}
      </nav>
      <div className="head-right">
        <span className="system">
          <i />
          {city} workspace
        </span>
        <button
          className="theme"
          aria-label="Toggle theme"
          aria-pressed={dark}
          onClick={toggleTheme}
        >
          {dark ? <Sun size={17} /> : <Moon size={17} />}
        </button>
      </div>
    </header>
  );
}
