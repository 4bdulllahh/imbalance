"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { KeysModal, openKeys } from "./KeysModal";
import { CurrencyPicker } from "./Money";
import { PriceAge } from "./Prices";
import { SkinSearch } from "./SkinSearch";
import { TRACKER_CHANGED } from "./Tracker";

const LINKS = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/tradeups", label: "Trade-ups", icon: "tradeups" },
  { href: "/deals", label: "Deals", icon: "deals" },
  { href: "/tracker", label: "My skins", icon: "skins" },
  { href: "/practice", label: "Practice", icon: "practice" },
] as const;

function toggleTheme() {
  const dark = document.documentElement.classList.toggle("dark");
  try {
    localStorage.setItem("imbalance-theme", dark ? "dark" : "light");
  } catch {}
}

/** How many things under My skins can be done now: sales that pay, and full trade-ups. */
function useReadyCount(path: string) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const load = () =>
      fetch("/api/tracker")
        .then(
          (r) =>
            r.json() as Promise<{
              steps: { kind: string; marketHashName: string }[];
              ready: unknown[];
            }>,
        )
        .then((t) =>
          setCount(
            new Set(
              t.steps
                .filter((s) => s.kind === "sell")
                .map((s) => s.marketHashName),
            ).size + t.ready.length,
          ),
        )
        .catch(() => setCount(0));
    void load();
    window.addEventListener(TRACKER_CHANGED, load);
    return () => window.removeEventListener(TRACKER_CHANGED, load);
  }, [path]);
  return count;
}

function ReadyBadge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="num rounded-full bg-accent px-1.5 text-xs leading-4 text-white dark:text-black">
      {count}
      <span className="sr-only"> ready</span>
    </span>
  );
}

export function Header() {
  const path = usePathname();
  const ready = useReadyCount(path);
  return (
    <>
      <header className="site-header sticky top-0 z-20 border-b border-line bg-panel/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[88rem] items-center gap-x-6 px-4 py-3">
          <Link
            href="/"
            className="flex items-center gap-2 font-display text-lg font-bold"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- tiny local SVG, no optimizing needed */}
            <img src="/logo.svg" alt="" width={32} height={32} />
            Imbalance
          </Link>
          <nav aria-label="Main" className="hidden gap-1 text-sm md:flex">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-current={path === l.href ? "page" : undefined}
                className={`rounded-xl px-3 py-1.5 font-medium transition-colors ${
                  path === l.href
                    ? "bg-accent/15 text-accent"
                    : "text-muted hover:text-text"
                }`}
              >
                {l.label}{" "}
                {l.href === "/tracker" && <ReadyBadge count={ready} />}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <SkinSearch />
            <Link
              href="/catalog"
              className="btn p-2 lg:hidden"
              aria-label="Search skins"
            >
              <Icon name="search" className="size-4" />
            </Link>
            <PriceAge />
            <GearMenu />
          </div>
        </div>
      </header>
      <nav
        aria-label="Main (bottom)"
        className="site-tabs fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={path === l.href ? "page" : undefined}
            className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-medium ${
              path === l.href ? "text-accent" : "text-muted"
            }`}
          >
            <span className="relative">
              <Icon name={l.icon} />
              {l.href === "/tracker" && (
                <span className="absolute -top-1 left-4 flex">
                  <ReadyBadge count={ready} />
                </span>
              )}
            </span>
            {l.label}
          </Link>
        ))}
      </nav>
      <KeysModal />
    </>
  );
}

/** Everything that isn't daily use. A native popover: Esc or a click outside closes it. */
function GearMenu() {
  const menu = useRef<HTMLDivElement>(null);
  const close = () => menu.current?.hidePopover();
  const item =
    "block w-full rounded-xl px-3 py-2 text-left hover:bg-bg focus-visible:outline-2 focus-visible:outline-accent";
  return (
    <>
      <button
        className="btn p-2"
        popoverTarget="gear-menu"
        aria-label="Settings menu"
      >
        <Icon name="gear" className="size-4" />
      </button>
      <div
        ref={menu}
        id="gear-menu"
        popover="auto"
        className="pop panel fixed top-15 right-4 bottom-auto left-auto m-0 w-60 p-2 text-sm text-text"
      >
        <div className="flex items-center justify-between gap-3 px-3 py-2">
          <span>Currency</span>
          <CurrencyPicker />
        </div>
        <button className={item} onClick={toggleTheme}>
          Switch dark or light
        </button>
        <button
          className={item}
          onClick={() => {
            close();
            openKeys();
          }}
        >
          API keys (optional)
        </button>
        <Link className={item} href="/catalog" onClick={close}>
          Browse all skins
        </Link>
        <Link className={item} href="/settings" onClick={close}>
          All settings
        </Link>
      </div>
    </>
  );
}
