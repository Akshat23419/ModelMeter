import { Calculator } from "@/components/Calculator";
import { MODELS, PROVIDER_LABELS, PRICING_CHECKED_ON } from "@/lib/pricing";
import type { ProviderId } from "@/lib/types";

/**
 * ModelMeter landing + calculator.
 * Hero -> workload form -> results -> auditable pricing table.
 * Plain-English intake (Day 4) sits above the manual form;
 * lead capture/share land Day 5.
 */
export default function Home() {
  const providers = Object.keys(PROVIDER_LABELS) as ProviderId[];

  return (
    <div className="min-h-full bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-4">
          <p className="font-semibold tracking-tight">
            ModelMeter{" "}
            <span className="font-normal text-zinc-500">by Meterline</span>
          </p>
          <p className="hidden text-sm text-zinc-500 sm:block">
            Free · No login · Prices checked {PRICING_CHECKED_ON}
          </p>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-6 py-14">
        <section className="max-w-2xl">
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            What should your LLM workload actually cost?
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-zinc-600">
            Most teams pick one model at launch and never revisit it — then
            send simple classification work to a frontier model for a year.
            Describe your workload below and see what you spend today, which
            cheaper models would do the same job responsibly, and what
            staying with your provider would cost instead.
          </p>
          <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-zinc-600">
            <li>Deterministic math, no AI guessing</li>
            <li>Official published pricing</li>
            <li>Both switch and stay-put options</li>
          </ul>
        </section>

        <div className="mt-14">
          <Calculator />
        </div>

        <section aria-labelledby="pricing-heading" className="mt-20">
          <h2 id="pricing-heading" className="text-xl font-semibold tracking-tight">
            Pricing catalogue
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            Every figure checked against the provider&apos;s official pricing
            page on {PRICING_CHECKED_ON}. Sources in PRICING_SOURCES.md.
            DeepSeek rates are off-peak list; the engine prices it at a
            peak/off-peak blend (~1.208x).
          </p>
          <div className="mt-6 grid gap-x-10 gap-y-8 md:grid-cols-2">
            {providers.map((provider) => (
              <div key={provider}>
                <h3 className="text-sm font-semibold tracking-wide text-zinc-700 uppercase">
                  {PROVIDER_LABELS[provider]}
                </h3>
                <ul className="mt-2 divide-y divide-zinc-200">
                  {MODELS.filter((m) => m.provider === provider).map((m) => (
                    <li
                      key={m.id}
                      className="flex items-baseline justify-between gap-3 py-2 text-sm"
                    >
                      <span>
                        {m.name}{" "}
                        <span className="text-zinc-500">· tier {m.tier}</span>
                      </span>
                      <span className="text-zinc-600 tabular-nums">
                        ${m.inputPerMTok} in / ${m.outputPerMTok} out
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <footer className="mt-20 border-t border-zinc-200 pt-6 pb-4 text-sm text-zinc-500">
          ModelMeter by Meterline — committed-use LLM capacity at a discount,
          routed to the cheapest model that can handle each request.
        </footer>
      </main>
    </div>
  );
}
