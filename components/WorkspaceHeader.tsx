"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { Preferences } from "@/lib/workspace-link";
import type { XY } from "@/lib/model";
import { FlaskConical } from "lucide-react";
const Simulator = dynamic(() => import("./Simulator"), { ssr: false });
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
      setDark((localStorage.getItem("geojeo:theme") ?? localStorage.getItem("geointel:theme")) === "dark");
    } catch {}
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  function toggleTheme() {
    setDark(!dark);
    try {
      localStorage.setItem("geojeo:theme", dark ? "light" : "dark");
    } catch {}
  }
  return { dark, toggleTheme };
}

export default function WorkspaceHeader({
  city,
  active,
  onNavigate,
  onSimulate,
  scenario,
  compareCount,
  dark,
  toggleTheme,
}: {
  scenario: { city: string; prefs?: Preferences; point?: XY };
  city: string;
  onSimulate?: () => void;
  active: Destination;
  onNavigate: (destination: Destination) => void;
  compareCount: number;
  dark: boolean;
  toggleTheme: () => void;
}) {
  const [simulating, setSimulating] = useState(false);
  return (
    <>
      <header className="workspace-header">
        <Link className="brand" href="/" aria-label="GeoJeo home">
          <span className="brand-icon">
            <Layers3 size={23} strokeWidth={2.2} />
          </span>
          Geo<span>Jeo</span>
        </Link>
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
          <button
            aria-label="Market Simulator"
            aria-haspopup="dialog"
            onClick={onSimulate ?? (() => setSimulating(true))}
          >
            <FlaskConical size={16} />
            <span className="nav-full">Simulator</span>
            <span className="nav-short">Simulate</span>
          </button>
        </nav>
        <div className="head-right">
          <div className="workspace-credit">
            <span className="system">
              <i />
              {city} workspace
            </span>
            <a href="https://www.gracepointsolutions.io/" target="_blank" rel="noopener noreferrer">
              Powered by GracePoint Solutions
            </a>
          </div>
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
      {simulating && (
        <Simulator {...scenario} onClose={() => setSimulating(false)} />
      )}
    </>
  );
}
