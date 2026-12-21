"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import USCityPicker from "./USCityPicker";
import catalog from "@/config/cities.json";
import { workspaceLink, type Preferences } from "@/lib/workspace-link";
import type { DatasetMetadata, Payload, XY } from "@/lib/model";
import Workspace from "./Workspace";
type Props = {
  id: string;
  available: string[];
  prefs: Preferences;
  meta?: DatasetMetadata;
  initial?: Payload;
  point?: XY | null;
  options?: string[];
  issue?: string;
};
export default function CityHost(props: Props) {
  const router = useRouter(),
    [pending, transition] = useTransition(),
    [target, setTarget] = useState(""),
    [pendingPrefs, setPendingPrefs] = useState(props.prefs);
  function go(id: string, p: Preferences, point?: XY, release?: string) {
    setTarget(id);
    setPendingPrefs(p);
    transition(() =>
      router.replace(workspaceLink(id, p, release, point), { scroll: false }),
    );
  }
  const active = catalog.find((c) => c.id === (pending ? target : props.id));
  function picker(p: Preferences) {
    return (
      <USCityPicker
        label={active ? active.name + ", " + active.state : "Choose city"}
        onSelect={(id) =>
          router.push(
            workspaceLink(id, p, undefined, undefined, "city") +
              "&view=buildings",
          )
        }
      />
    );
  }
  if (pending || !props.meta || !props.initial || props.issue)
    return (
      <main className="city-loading">
        <h1>GeoJeo</h1>
        {picker(pending ? pendingPrefs : props.prefs)}
        <p role="status">
          {pending
            ? "Loading " + (active?.name ?? "workspace") + "…"
            : props.issue}
        </p>
        {!pending && props.meta && props.issue && (
          <button
            className="primary"
            onClick={() =>
              go(
                props.id,
                props.prefs,
                props.point ?? undefined,
                props.meta?.release,
              )
            }
          >
            Use release {props.meta.release}
          </button>
        )}
      </main>
    );
  return (
    <Workspace
      key={JSON.stringify([props.id, props.point, props.prefs])}
      cityId={props.id}
      picker={picker}
      onCity={go}
      options={props.options ?? []}
      prefs={props.prefs}
      initialPoint={props.point ?? null}
      meta={props.meta}
      initial={props.initial}
    />
  );
}
