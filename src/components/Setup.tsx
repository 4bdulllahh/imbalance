"use client";

import { useEffect, useRef, useState } from "react";
import { CurrencyPicker, useMoney } from "./Money";
import { Term } from "./Term";
import { numeric } from "./ui";
import { savePrefs } from "./usePrefs";

const LEVELS = [
  {
    id: "new",
    title: "I'm new to this",
    text: "Simple cards, plain words and one step at a time.",
  },
  {
    id: "some",
    title: "I've done a few",
    text: "Simple cards. The full table is one click away.",
  },
  {
    id: "pro",
    title: "I know my way around",
    text: "Opens Trade-ups in Pro view with every number.",
  },
] as const;
const QUICK = [10, 25, 50, 100];

/** Three short questions on the first visit. Prices load in the background meanwhile. */
export function Setup() {
  const { currency, rates } = useMoney();
  const [step, setStep] = useState(0);
  const [level, setLevel] = useState<(typeof LEVELS)[number]["id"]>("new");
  const [budget, setBudget] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  // Keyboard and screen reader users land on the new question, not on a removed button.
  useEffect(() => {
    if (step > 0) title.current?.focus();
  }, [step]);

  const finish = (amount: string) => {
    const usd = Math.round((Number(amount) / (rates[currency] ?? 1)) * 100);
    savePrefs({
      setupDone: true,
      view: level === "pro" ? "table" : "cards",
      budgetCents: usd > 0 ? usd : null,
    });
  };

  return (
    <section
      key={step}
      className="panel rise mx-auto mt-4 max-w-2xl p-5 sm:mt-10 sm:p-8"
    >
      <div className="flex items-center justify-between text-sm text-muted">
        <span>Question {step + 1} of 3</span>
        <button
          className="underline hover:text-text"
          onClick={() => savePrefs({ setupDone: true })}
        >
          Skip
        </button>
      </div>
      <h1
        ref={title}
        tabIndex={-1}
        className="mt-3 text-2xl font-bold outline-none sm:text-3xl"
      >
        {
          [
            "Have you done trade-ups before?",
            "Which money do you use?",
            "What's the most you'd spend on one trade-up?",
          ][step]
        }
      </h1>

      {step === 0 && (
        <>
          <p className="mt-2 text-muted">
            A <Term k="tradeup">trade-up</Term> turns 10 skins into 1 better
            one. Imbalance finds the ones that pay.
          </p>
          <div className="mt-5 grid gap-3">
            {LEVELS.map((l) => (
              <button
                key={l.id}
                className="lift rounded-2xl border border-line bg-bg p-4 text-left focus-visible:outline-2 focus-visible:outline-accent"
                onClick={() => {
                  setLevel(l.id);
                  setStep(1);
                }}
              >
                <span className="block font-semibold">{l.title}</span>
                <span className="text-sm text-muted">{l.text}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {step === 1 && (
        <>
          <p className="mt-2 text-muted">
            Every price is shown in this. You can change it in the menu at the
            top right.
          </p>
          <div className="mt-5 flex items-center gap-3">
            <CurrencyPicker id="setup-currency" />
            <button className="btn-primary" onClick={() => setStep(2)}>
              Next
            </button>
            <button className="btn" onClick={() => setStep(0)}>
              Back
            </button>
          </div>
        </>
      )}

      {step === 2 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            finish(budget);
          }}
        >
          <p className="mt-2 text-muted">
            A trade-up can lose most of what you put in, so only use money you
            can afford to lose.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {QUICK.map((q) => (
              <button
                key={q}
                type="button"
                className="btn num px-5 py-3 text-lg"
                onClick={() => finish(String(q))}
              >
                {q} {currency}
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label className="sr-only" htmlFor="setup-budget">
              Another amount in {currency}
            </label>
            <input
              id="setup-budget"
              className="input w-44"
              inputMode="decimal"
              placeholder={`Other amount (${currency})`}
              value={budget}
              onChange={(e) => setBudget(numeric(e.target.value))}
            />
            <button className="btn-primary">
              {Number(budget) > 0 ? "Show my best trade-up" : "No limit"}
            </button>
            <button type="button" className="btn" onClick={() => setStep(1)}>
              Back
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
