"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { SkinSummary } from "@/lib/queries";
import { SkinDetail } from "./Catalog";
import { useMoney } from "./Money";
import { Icon } from "./Icon";
import { SkinImage, SkinName } from "./ui";

/** Header search: top matches as you type, Enter opens the full Browse skins page. */
export function SkinSearch() {
  const { money } = useMoney();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<{ q: string; skins: SkinSummary[] }>({
    q: "",
    skins: [],
  });
  const [picked, setPicked] = useState<string | null>(null);
  const text = q.trim();

  useEffect(() => {
    if (text.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/skins?q=${encodeURIComponent(text)}`, { signal: ctrl.signal })
        .then((r) => r.json() as Promise<{ skins: SkinSummary[] }>)
        .then((r) => setFound({ q: text, skins: r.skins.slice(0, 6) }))
        .catch((err: unknown) => {
          if (!ctrl.signal.aborted) console.error(err);
        });
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [text]);

  const showing = open && text.length >= 2 && found.q !== "";
  return (
    <div
      className="relative hidden w-56 lg:block"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
    >
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setOpen(false);
          router.push(`/catalog?q=${encodeURIComponent(text)}`);
        }}
      >
        <label className="sr-only" htmlFor="skin-search">
          Search skins
        </label>
        <Icon
          name="search"
          className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted"
        />
        <input
          id="skin-search"
          type="search"
          autoComplete="off"
          className="input w-full pl-9"
          placeholder="Search any skin"
          value={q}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
        />
      </form>
      {showing && (
        <div className="panel absolute top-full right-0 z-30 mt-2 w-80 p-1">
          {found.skins.length === 0 && (
            <p className="p-3 text-sm text-muted">No skins match.</p>
          )}
          <ul aria-label="Matching skins">
            {found.skins.map((s) => (
              <li key={s.id}>
                <button
                  className="flex w-full items-center gap-3 rounded-xl p-2 text-left text-sm hover:bg-bg focus-visible:outline-2 focus-visible:outline-accent"
                  onClick={() => {
                    setPicked(s.id);
                    setOpen(false);
                  }}
                >
                  {s.image && <SkinImage src={s.image} className="h-9" />}
                  <SkinName
                    name={s.name}
                    rarity={s.rarity}
                    className="min-w-0 flex-1 truncate"
                  />
                  <span className="text-muted">
                    {s.fromCents != null ? money(s.fromCents) : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {picked && <SkinDetail id={picked} onClose={() => setPicked(null)} />}
    </div>
  );
}
