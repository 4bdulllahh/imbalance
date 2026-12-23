"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import type { Holding, Portfolio, Settings } from "@/lib/tracker";
import type { NextStep } from "@/lib/timeline";
import { MARKETPLACES, type MarketplaceId } from "@/lib/fees";
import { useMoney } from "./Money";
import type { Progress, ReadyTradeUp } from "@/lib/progress";
import { ProgressPanel } from "./Progress";
import { PatternHint } from "./PatternPrice";
import { ResultCard } from "./ResultCard";
import { CountUp } from "./CountUp";
import { Modal, SkinImage, SkinName } from "./ui";
import { Term } from "./Term";
import { FloatBadges } from "./FloatBadges";
import { patternKind } from "@/lib/patterns";
import { RARITY_COLORS } from "@/lib/rarity";

type Row = Holding & {
  image: string | null;
  rarity: string | null;
  valueCents: number | null;
  volume30d: number;
  look: string | null;
  times: number | null;
  special: boolean;
};
type Data = {
  holdings: Row[];
  settings: Settings;
  portfolio: Portfolio;
  steps: NextStep[];
  comeBackAt: number | null;
  ready: ReadyTradeUp[];
  progress: Progress;
};

const day = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
// "sv" writes dates as YYYY-MM-DD in local time, so it is right after midnight too.
const today = () => new Date().toLocaleDateString("sv");

export const TRACKER_CHANGED = "imbalance-tracker";

async function post(body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch("/api/tracker", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as Record<string, unknown> & {
    error?: string;
  };
  if (!res.ok) throw new Error(json.error ?? "That didn't work. Try again.");
  // The menu counts what is ready.
  window.dispatchEvent(new Event(TRACKER_CHANGED));
  return json;
}

export function Tracker() {
  const { money, rates, currency } = useMoney();
  const [data, setData] = useState<Data | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [selected, setSelected] = useState<number[]>([]);
  const [made, setMade] = useState<Row | null>(null);
  const toUsdCents = (v: string) =>
    Math.round((Number(v) / (rates[currency] ?? 1)) * 100);

  const load = useCallback(async () => {
    const res = await fetch("/api/tracker");
    const fresh = (await res.json()) as Data;
    setData(fresh);
    return fresh;
  }, []);

  useEffect(() => {
    fetch("/api/tracker")
      .then((r) => r.json() as Promise<Data>)
      .then(setData)
      .catch(() =>
        setMessage({
          ok: false,
          text: "Could not load your tracker. Is the app still running?",
        }),
      );
  }, []);

  async function run(body: unknown, done: string) {
    setMessage(null);
    try {
      await post(body);
      await load();
      setMessage({ ok: true, text: done });
      return true;
    } catch (err) {
      setMessage({
        ok: false,
        text: err instanceof Error ? err.message : "That didn't work.",
      });
      return false;
    }
  }

  if (!data)
    return (
      <p className="text-sm text-muted">{message?.text ?? "Loading..."}</p>
    );
  const held = data.holdings.filter((h) => h.status === "holding");
  const past = data.holdings.filter((h) => h.status !== "holding");
  const p = data.portfolio;
  // Server decides what is still trade-locked, so render stays pure.
  const locked = new Set(
    data.steps.filter((s) => s.kind === "wait").map((s) => s.id),
  );
  const tone = (c: number) => (c >= 0 ? "text-good" : "text-bad");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">My skins</h1>
        <p className="text-sm text-muted">
          Everything you bought, traded up and sold. Values are what you would
          keep if you sold on {MARKETPLACES[data.settings.sellMarket].label}{" "}
          today, after its <Term k="fee">fee</Term>. New skins have a{" "}
          <Term k="hold">trade lock</Term>.
        </p>
      </div>

      {message && (
        <p
          role="status"
          className={`text-sm ${message.ok ? "text-good" : "text-bad"}`}
        >
          {message.text}
        </p>
      )}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Paid for what you hold", cents: p.investedCents, cls: "" },
          { label: "Worth now", cents: p.valueCents, cls: "" },
          {
            label: "Profit if you sold now",
            cents: p.unrealizedCents,
            cls: tone(p.unrealizedCents),
          },
          {
            label: "Profit already made",
            cents: p.realizedCents,
            cls: tone(p.realizedCents),
          },
        ].map((c, i) => (
          <div
            key={c.label}
            className="panel rise p-4"
            style={{ "--i": i } as React.CSSProperties}
          >
            <dt className="text-xs text-muted">{c.label}</dt>
            <dd className={`num mt-1 text-2xl ${c.cls}`}>
              <CountUp value={c.cents} format={money} />
            </dd>
          </div>
        ))}
      </dl>

      <NextSteps {...data} />

      <details className="panel p-4" open={held.length === 0 || undefined}>
        <summary className="cursor-pointer font-semibold">
          Add a skin you bought
        </summary>
        <AddPurchase
          onAdd={(item) =>
            run({ action: "buy", item }, "Added to your tracker.")
          }
          toUsdCents={toUsdCents}
          currency={currency}
        />
      </details>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">What you hold ({held.length})</h2>
        {held.length === 0 ? (
          <div className="panel p-5 text-sm">
            <p>
              Nothing yet. Pick a trade-up and press &quot;I bought these&quot;,
              or add a skin above.
            </p>
            <Link href="/tradeups" className="btn-primary mt-3 inline-block">
              Find a trade-up
            </Link>
          </div>
        ) : (
          <ul className="space-y-2">
            {groupHoldings(held).map((g) => (
              <HoldingGroup
                key={`${g[0].marketHashName}|${g[0].version}|${g[0].pattern}`}
                items={g}
                onPattern={(id, pattern) =>
                  run(
                    { action: "pattern", id, pattern },
                    pattern == null ? "Pattern removed." : "Pattern saved.",
                  )
                }
                locked={locked}
                picked={selected}
                onPick={(ids) =>
                  setSelected((s) => [
                    ...s.filter((id) => !g.some((h) => h.id === id)),
                    ...ids,
                  ])
                }
                actions={(h) => (
                  <>
                    <SellButton
                      holding={h}
                      currency={currency}
                      defaultMarket={data.settings.sellMarket}
                      onSell={(soldCents, market) =>
                        run(
                          {
                            action: "sell",
                            id: h.id,
                            soldCents,
                            market,
                            soldAt: Date.now(),
                          },
                          `Sold ${h.marketHashName}.`,
                        )
                      }
                      toUsdCents={toUsdCents}
                    />
                    <button
                      className="text-bad underline"
                      onClick={() => {
                        if (
                          confirm(
                            `Delete ${h.marketHashName} from My skins? This can't be undone.`,
                          )
                        ) {
                          setSelected((s) => s.filter((id) => id !== h.id));
                          void run({ action: "delete", id: h.id }, "Deleted.");
                        }
                      }}
                    >
                      Delete
                    </button>
                  </>
                )}
              />
            ))}
          </ul>
        )}
        <RecordTradeUp
          count={selected.length}
          onRecord={async (output) => {
            setMessage(null);
            try {
              const { id } = await post({
                action: "tradeup",
                inputIds: selected,
                output,
                at: Date.now(),
              });
              setSelected([]);
              const fresh = await load();
              setMade(fresh.holdings.find((h) => h.id === id) ?? null);
            } catch (err) {
              setMessage({
                ok: false,
                text: err instanceof Error ? err.message : "That didn't work.",
              });
            }
          }}
        />
      </section>

      {data.holdings.length > 0 && <ProgressPanel progress={data.progress} />}

      {past.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">History</h2>
          <div className="panel overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted">
                <tr>
                  <th className="p-2 font-normal">Item</th>
                  <th className="p-2 font-normal">Paid</th>
                  <th className="p-2 font-normal">Result</th>
                </tr>
              </thead>
              <tbody>
                {past.map((h) => (
                  <tr key={h.id} className="border-t border-line">
                    <td className="p-2">{h.marketHashName}</td>
                    <td className="p-2">{money(h.costCents)}</td>
                    <td className="p-2">
                      {h.status === "used" ? (
                        <span className="text-muted">Used in a trade-up</span>
                      ) : (
                        <span
                          className={tone((h.soldNetCents ?? 0) - h.costCents)}
                        >
                          Sold for {money(h.soldCents)} on{" "}
                          {MARKETPLACES[h.soldOn as MarketplaceId]?.label ??
                            h.soldOn}
                          , kept {money(h.soldNetCents)} (
                          {(h.soldNetCents ?? 0) > h.costCents && "+"}
                          {money((h.soldNetCents ?? 0) - h.costCents)})
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {made && (
        <Modal
          size="md"
          title="Your trade-up"
          subtitle="Saved under My skins."
          onClose={() => setMade(null)}
        >
          <ResultCard
            item={made.marketHashName}
            image={made.image}
            rarity={made.rarity}
            netCents={made.valueCents}
            costCents={made.costCents}
          />
          <div className="mt-4 text-center">
            <PatternHint name={made.marketHashName} />
          </div>
        </Modal>
      )}

      <SettingsAndBackup
        settings={data.settings}
        onSave={(settings) =>
          run({ action: "settings", settings }, "Settings saved.")
        }
        onImport={(d) => run({ action: "import", data: d }, "Backup restored.")}
      />
    </div>
  );
}

/** Ten of the same skin belong together. */
function groupHoldings(held: Row[]): Row[][] {
  const groups = new Map<string, Row[]>();
  for (const h of held) {
    // A known pattern has its own price, so it gets its own line.
    const key = `${h.marketHashName}|${h.version}|${h.pattern ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), h]);
  }
  return [...groups.values()];
}

function HoldingGroup({
  items,
  locked,
  picked,
  onPick,
  onPattern,
  actions,
}: {
  items: Row[];
  locked: Set<number>;
  picked: number[];
  onPick: (ids: number[]) => void;
  onPattern: (id: number, pattern: number | null) => Promise<boolean>;
  actions: (h: Row) => React.ReactNode;
}) {
  const { money } = useMoney();
  const [first] = items;
  const paid = items.reduce((s, h) => s + h.costCents, 0);
  const worth =
    first.valueCents == null ? null : first.valueCents * items.length;
  const waiting = items.filter((h) => locked.has(h.id));
  const count = items.filter((h) => picked.includes(h.id)).length;
  // Unlocked ones first, so a trade-up never picks a locked skin while a free one is left.
  const order = [...items].sort((a, b) => a.tradableAt - b.tradableAt);
  const unlocks = (h: Row) =>
    locked.has(h.id) ? (
      `Unlocks ${day(h.tradableAt)}`
    ) : (
      <span className="text-good">Unlocked</span>
    );
  return (
    <li className="panel p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {first.image && (
          <SkinImage
            src={first.image}
            glow={RARITY_COLORS[first.rarity ?? ""]}
            className="h-14"
          />
        )}
        <div className="min-w-44 flex-1">
          <div className="font-medium">
            {items.length > 1 && (
              <span className="num text-accent">{items.length}x </span>
            )}
            <SkinName name={first.marketHashName} rarity={first.rarity} />
          </div>
          <div className="text-sm text-muted">
            {waiting.length === 0 || items.length === 1
              ? unlocks(first)
              : waiting.length === items.length
                ? `Unlocks from ${day(Math.min(...waiting.map((h) => h.tradableAt)))}`
                : `${items.length - waiting.length} unlocked, ${waiting.length} still locked`}
            {items.length === 1 && first.float != null && (
              <span className="ml-2 font-mono text-xs">
                {first.float.toFixed(6)}
                <FloatBadges float={first.float} />
              </span>
            )}
          </div>
          {items.length === 1 || first.pattern != null ? (
            <PatternField
              key={first.pattern}
              holding={first}
              onSave={onPattern}
            />
          ) : (
            <PatternHint name={first.marketHashName} />
          )}
        </div>
        <div className="text-right text-sm">
          <div>
            Worth <strong className="num">{money(worth)}</strong>
          </div>
          <div className="text-muted">
            Paid {money(paid)}
            {worth != null && (
              <strong
                className={`num ml-2 ${worth >= paid ? "text-good" : "text-bad"}`}
              >
                {worth > paid && "+"}
                {money(worth - paid)}
              </strong>
            )}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted">Used in a trade-up</span>
          <select
            className="input"
            value={count}
            onChange={(e) =>
              onPick(order.slice(0, Number(e.target.value)).map((h) => h.id))
            }
          >
            {Array.from({ length: Math.min(items.length, 10) + 1 }, (_, i) => (
              <option key={i}>{i}</option>
            ))}
          </select>
        </label>
        {items.length === 1 && (
          <div className="flex items-center gap-3 text-sm">
            {actions(first)}
          </div>
        )}
      </div>
      {items.length > 1 && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-muted hover:text-text">
            {patternKind(first.marketHashName)
              ? "Sell, delete or add a pattern"
              : "Sell or delete one"}
          </summary>
          <ul className="mt-2 divide-y divide-line">
            {order.map((h) => (
              <li
                key={h.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2"
              >
                <span className="flex-1">
                  Paid {money(h.costCents)}
                  {h.float != null && (
                    <span className="ml-2 font-mono text-xs text-muted">
                      {h.float.toFixed(6)}
                      <FloatBadges float={h.float} />
                    </span>
                  )}
                </span>
                {first.pattern == null && (
                  <PatternField holding={h} onSave={onPattern} />
                )}
                <span className="text-muted">{unlocks(h)}</span>
                <span className="flex items-center gap-3">{actions(h)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

/** The pattern number of one skin you hold, and what it does to the price. */
function PatternField({
  holding: h,
  onSave,
}: {
  holding: Row;
  onSave: (id: number, pattern: number | null) => Promise<boolean>;
}) {
  const [text, setText] = useState(h.pattern == null ? "" : String(h.pattern));
  const [open, setOpen] = useState(h.pattern == null);
  const [busy, setBusy] = useState(false);
  if (!patternKind(h.marketHashName)) return null;
  if (!open)
    return (
      <p className="text-sm">
        Pattern <strong className="num">{h.pattern}</strong>
        {h.look && `, ${h.look}`}
        {h.special && (
          <strong className="text-good">
            {h.times == null
              ? ", rare. Too few sales to price it, so check CSFloat."
              : `, sells for about ${h.times < 10 ? h.times.toFixed(1) : Math.round(h.times)}x normal`}
          </strong>
        )}{" "}
        <button
          className="text-accent underline"
          aria-label="Change pattern"
          onClick={() => setOpen(true)}
        >
          Change
        </button>
      </p>
    );
  return (
    <form
      className="mt-1 flex flex-wrap items-center gap-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        void onSave(h.id, text ? Number(text) : null).then((ok) => {
          setBusy(false);
          if (ok && text) setOpen(false);
        });
      }}
    >
      <label className="flex items-center gap-2">
        <Term k="pattern">Pattern number</Term>
        <PatternInput value={text} onChange={setText} />
      </label>
      <button
        className="btn px-3 py-1"
        disabled={busy || (!text && h.pattern == null)}
      >
        {busy ? "Checking sales..." : "Save"}
      </button>
    </form>
  );
}

function PatternInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <input
      className="input num w-20"
      inputMode="numeric"
      aria-label="Pattern number"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))}
    />
  );
}

export function NextSteps({
  steps,
  comeBackAt,
  ready,
}: {
  steps: NextStep[];
  comeBackAt: number | null;
  ready: ReadyTradeUp[];
}) {
  const { money } = useMoney();
  if (steps.length === 0) return null;
  const text: Record<NextStep["kind"], (s: NextStep) => string> = {
    sell: (s) =>
      `Sell ${s.marketHashName}: unlocked, worth ${money(s.gainCents)} more than you paid`,
    hold: (s) =>
      `${s.marketHashName} ${s.special ? `has a rare pattern${s.gainCents == null ? " with too few sales to price. Look at CSFloat before you sell it." : `. Selling now loses ${money(-s.gainCents)}, so hold it.`}` : `is unlocked, but ${s.gainCents == null ? "has no market price" : s.gainCents === 0 ? "selling now only gets back what you paid" : `selling now loses ${money(-s.gainCents)}`}. ${s.limited ? "Trade-ups don't take it, so hold it or sell it." : "Hold or use it in a trade-up."}`}`,
    wait: (s) => `${s.marketHashName} unlocks ${day(s.at)}`,
  };
  // Ten of the same skin are one line, not ten.
  const groups = new Map<string, { step: NextStep; count: number }>();
  for (const s of steps) {
    const key = text[s.kind](s);
    const g = groups.get(key);
    if (g) g.count++;
    else groups.set(key, { step: s, count: 1 });
  }
  return (
    <section className="panel p-4">
      <h2 className="font-semibold">Next steps</h2>
      {ready.map((r) => (
        <p
          key={r.rarity + r.stattrak}
          className="mt-2 rounded-xl border border-accent bg-accent/10 p-3 text-sm"
        >
          <strong>You can do a trade-up now.</strong> You hold {r.count}{" "}
          unlocked {r.stattrak && "StatTrak "}
          {r.rarity} skins. If you bought them for one, do it in CS2, then
          record it under My skins.
        </p>
      ))}
      {comeBackAt && (
        <p className="mt-1 text-sm">
          Come back on <strong>{day(comeBackAt)}</strong>, when your next item
          unlocks.
        </p>
      )}
      <ul className="mt-2 space-y-1 text-sm">
        {[...groups].slice(0, 8).map(([line, { step: s, count }]) => (
          <li
            key={line}
            className={
              s.kind === "sell"
                ? "text-good"
                : s.kind === "wait"
                  ? "text-muted"
                  : ""
            }
          >
            {count > 1 && <strong className="num">{count}x </strong>}
            {line}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Text box that suggests exact market names while you type. */
function ItemInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  const [names, setNames] = useState<string[]>([]);
  return (
    <>
      <input
        className="input"
        list={id}
        required
        autoComplete="off"
        value={value}
        onChange={(e) => {
          const q = e.target.value;
          onChange(q);
          if (q.trim().length < 2) return;
          fetch(`/api/names?q=${encodeURIComponent(q)}`)
            .then((r) => r.json() as Promise<{ names: string[] }>)
            .then((r) => setNames(r.names))
            .catch(() => setNames([]));
        }}
        placeholder="AK-47 | Redline (Field-Tested)"
      />
      <datalist id={id}>
        {names.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
    </>
  );
}

function AddPurchase({
  onAdd,
  toUsdCents,
  currency,
}: {
  onAdd: (item: Record<string, unknown>) => Promise<boolean>;
  toUsdCents: (v: string) => number;
  currency: string;
}) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [float, setFloat] = useState("");
  const [date, setDate] = useState(today);
  const [source, setSource] = useState<MarketplaceId>("skinport");
  const [count, setCount] = useState("1");
  const [pattern, setPattern] = useState("");
  const hasPattern = patternKind(name) != null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = Math.min(10, Math.max(1, Number(count) || 1));
    for (let i = 0; i < n; i++) {
      const ok = await onAdd({
        marketHashName: name,
        costCents: toUsdCents(price),
        float: float ? Number(float) : null,
        pattern: hasPattern && pattern ? Number(pattern) : null,
        boughtAt: new Date(`${date}T12:00:00`).getTime(),
        source,
      });
      if (!ok) return;
    }
    setName("");
    setPrice("");
    setFloat("");
    setPattern("");
    setCount("1");
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      className="mt-3 flex flex-wrap items-end gap-3 text-sm"
    >
      <label className="flex min-w-60 flex-1 flex-col gap-1">
        <span className="text-muted">Skin</span>
        <ItemInput value={name} onChange={setName} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-muted">Price each ({currency})</span>
        <input
          className="input w-28"
          inputMode="decimal"
          required
          value={price}
          onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-muted">How many</span>
        <input
          className="input w-16"
          inputMode="numeric"
          value={count}
          onChange={(e) => setCount(e.target.value.replace(/\D/g, ""))}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-muted">Float (optional)</span>
        <input
          className="input w-28"
          inputMode="decimal"
          value={float}
          onChange={(e) => setFloat(e.target.value.replace(/[^\d.]/g, ""))}
          placeholder="0.1534"
        />
      </label>
      {hasPattern && (
        <label className="flex flex-col gap-1">
          <span className="text-muted">Pattern (optional)</span>
          <PatternInput value={pattern} onChange={setPattern} />
        </label>
      )}
      <label className="flex flex-col gap-1">
        <span className="text-muted">Bought on</span>
        <input
          className="input"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-muted">Where</span>
        <select
          className="input"
          value={source}
          onChange={(e) => setSource(e.target.value as MarketplaceId)}
        >
          {Object.values(MARKETPLACES).map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </label>
      <button className="btn-primary">Add</button>
    </form>
  );
}

function SellButton({
  holding,
  currency,
  defaultMarket,
  onSell,
  toUsdCents,
}: {
  holding: Row;
  currency: string;
  defaultMarket: MarketplaceId;
  onSell: (soldCents: number, market: MarketplaceId) => Promise<boolean>;
  toUsdCents: (v: string) => number;
}) {
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState("");
  const [market, setMarket] = useState(defaultMarket);
  if (!open)
    return (
      <button className="text-accent underline" onClick={() => setOpen(true)}>
        I sold this
      </button>
    );
  return (
    <form
      className="inline-flex flex-wrap items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        void onSell(toUsdCents(price), market).then(
          (ok) => ok && setOpen(false),
        );
      }}
    >
      <label className="sr-only" htmlFor={`sell-${holding.id}`}>
        Sale price in {currency}
      </label>
      <input
        id={`sell-${holding.id}`}
        className="input w-24"
        inputMode="decimal"
        required
        autoFocus
        placeholder={currency}
        value={price}
        onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))}
      />
      <select
        className="input"
        aria-label="Sold on"
        value={market}
        onChange={(e) => setMarket(e.target.value as MarketplaceId)}
      >
        {Object.values(MARKETPLACES).map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>
      <button className="btn-primary">Save</button>
      <button type="button" className="btn" onClick={() => setOpen(false)}>
        Cancel
      </button>
    </form>
  );
}

function RecordTradeUp({
  count,
  onRecord,
}: {
  count: number;
  onRecord: (output: {
    marketHashName: string;
    float: number | null;
    pattern: number | null;
  }) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [float, setFloat] = useState("");
  const [pattern, setPattern] = useState("");
  const hasPattern = patternKind(name) != null;
  if (count === 0)
    return (
      <p className="text-sm text-muted">
        Did a trade-up in CS2? Set how many of each skin you used above: 10 in
        total, or 5 red ones.
      </p>
    );
  const ready = count === 10 || count === 5;
  return (
    <form
      className="panel rise sticky bottom-20 z-10 flex flex-wrap items-end gap-3 border-accent p-4 text-sm md:bottom-4"
      onSubmit={(e) => {
        e.preventDefault();
        void onRecord({
          marketHashName: name,
          float: float ? Number(float) : null,
          pattern: hasPattern && pattern ? Number(pattern) : null,
        });
      }}
    >
      <p className="w-full">
        <strong className="num">{count}</strong> of 10 picked.{" "}
        {ready
          ? "What did you get?"
          : "A trade-up needs exactly 10 skins, or 5 red ones."}
      </p>
      {ready && (
        <>
          <label className="flex min-w-60 flex-1 flex-col gap-1">
            <span className="text-muted">Skin you got</span>
            <ItemInput value={name} onChange={setName} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-muted">Its float</span>
            <input
              className="input w-28"
              inputMode="decimal"
              value={float}
              onChange={(e) => setFloat(e.target.value.replace(/[^\d.]/g, ""))}
            />
          </label>
          {hasPattern && (
            <label className="flex flex-col gap-1">
              <span className="text-muted">Pattern (optional)</span>
              <PatternInput value={pattern} onChange={setPattern} />
            </label>
          )}
          <button className="btn-primary">Record trade-up</button>
        </>
      )}
    </form>
  );
}

function SettingsAndBackup({
  settings,
  onSave,
  onImport,
}: {
  settings: Settings;
  onSave: (s: Partial<Settings>) => Promise<boolean>;
  onImport: (data: unknown) => Promise<boolean>;
}) {
  const [holdDays, setHoldDays] = useState(String(settings.holdDays));
  return (
    <details className="panel p-4 text-sm">
      <summary className="cursor-pointer font-semibold">
        Settings and backup
      </summary>
      <div className="mt-3 flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1">
          <span className="text-muted">Trade lock after buying (days)</span>
          <input
            className="input w-20"
            inputMode="numeric"
            value={holdDays}
            onChange={(e) => setHoldDays(e.target.value.replace(/\D/g, ""))}
            onBlur={() => void onSave({ holdDays: Number(holdDays) })}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-muted">Value items as if sold on</span>
          <select
            className="input"
            value={settings.sellMarket}
            onChange={(e) =>
              void onSave({ sellMarket: e.target.value as MarketplaceId })
            }
          >
            {Object.values(MARKETPLACES).map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <a className="btn" href="/api/tracker/export">
          Download backup
        </a>
        <label className="btn cursor-pointer">
          Restore backup
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (
                !file ||
                !confirm(
                  "Restoring replaces everything in your tracker with the backup. Continue?",
                )
              )
                return;
              void file
                .text()
                .then((t) => onImport(JSON.parse(t)))
                .catch(() => onImport(null));
            }}
          />
        </label>
      </div>
    </details>
  );
}
