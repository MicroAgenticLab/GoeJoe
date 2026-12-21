"use client";
import { useEffect, useRef, useState } from "react";
import { MapPin, LocateFixed, ChevronDown } from "lucide-react";
import type { USCity } from "@/lib/us-cities";
export default function USCityPicker({
  label,
  onSelect,
}: {
  label: string;
  onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false),
    [q, setQ] = useState(""),
    [cities, setCities] = useState<USCity[]>([]),
    [offset, setOffset] = useState(0),
    [more, setMore] = useState(false),
    [message, setMessage] = useState(""),
    [suggested, setSuggested] = useState<USCity | null>(null);
  const ref = useRef<HTMLDivElement>(null),
    revision = useRef({ value: 0 });
  useEffect(() => {
    if (!open) return;
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(
          "/api/cities?q=" + encodeURIComponent(q) + "&offset=" + offset,
          { signal: ctl.signal },
        );
        if (!r.ok) throw Error();
        const data = await r.json();
        setCities((old) => (offset ? [...old, ...data.cities] : data.cities));
        setMore(data.more);
        setMessage(
          data.cities.length
            ? ""
            : "No matching cities. Try the city name and state.",
        );
      } catch {
        if (!ctl.signal.aborted)
          setMessage("City search could not load. Please try again.");
      }
    }, 80);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [q, offset, open]);
  useEffect(() => {
    if (!open) return;
    const session = revision.current;
    const dismiss = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      session.value++;
    };
  }, [open]);
  function select(id: string) {
    setOpen(false);
    try {
      localStorage.setItem("geojeo:building-mode", "3d");
    } catch {}
    onSelect(id);
  }
  function detect() {
    if (!navigator.geolocation) {
      setMessage("Location is unavailable. Search by city or state.");
      return;
    }
    const ticket = ++revision.current.value;
    setMessage("Finding your location…");
    setSuggested(null);
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        try {
          if (revision.current.value !== ticket) return;
          const r = await fetch("/api/cities", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify([p.coords.longitude, p.coords.latitude]),
          });
          if (!r.ok) throw Error();
          const data = await r.json();
          if (ticket !== revision.current.value) return;
          if (data?.exact) select(data.city.id);
          else {
            setSuggested(data?.city ?? null);
            setMessage(
              data?.city
                ? "Nearby city · confirm your selection"
                : "No nearby U.S. city found. Search by name.",
            );
          }
        } catch {
          if (ticket === revision.current.value)
            setMessage("Could not identify your city. Search by name.");
        }
      },
      () => {
        if (ticket === revision.current.value)
          setMessage("Location unavailable. Search by city or state.");
      },
      { timeout: 12000, maximumAge: 60000 },
    );
  }
  return (
    <div
      className="city-picker us-picker"
      ref={ref}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setOpen(false);
          ref.current?.querySelector<HTMLButtonElement>("button")?.focus();
        }
      }}
    >
      <button
        className="city-button"
        aria-label="Choose city"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setQ("");
          setOffset(0);
          setCities([]);
          setSuggested(null);
        }}
      >
        <MapPin size={15} />
        {label}
        <ChevronDown size={13} />
      </button>
      {open && (
        <div className="city-menu">
          <label>
            <input
              autoFocus
              aria-label="Search city or state"
              value={q}
              placeholder="City or state"
              onChange={(e) => {
                revision.current.value++;
                setQ(e.target.value);
                setOffset(0);
                setSuggested(null);
                setCities([]);
                setMore(false);
              }}
            />
          </label>
          <button onClick={detect}>
            <LocateFixed size={15} /> Detect my city
          </button>
          <div>
            {message && <p role="status">{message}</p>}
            {suggested && (
              <button onClick={() => select(suggested.id)}>
                Select {suggested.name}, {suggested.state}
              </button>
            )}
            {cities.map((c) => (
              <button key={c.id} onClick={() => select(c.id)}>
                <span>
                  <b>
                    {c.name}, {c.state}
                  </b>
                  <small>
                    {c.stateName} · {c.kind}
                  </small>
                </span>
              </button>
            ))}
            {more && (
              <button onClick={() => setOffset(cities.length)}>
                Show more cities
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
