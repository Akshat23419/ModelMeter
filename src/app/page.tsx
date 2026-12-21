import { MODELS, PROVIDER_LABELS, PRICING_CHECKED_ON } from "@/lib/pricing";
import type { ProviderId } from "@/lib/types";

/**
 * Day 1 placeholder landing page: proves the scaffold renders and shows
 * the pricing catalogue the engine runs on. The workload form lands
 * Day 2, results Day 2-3, plain-English intake Day 4.
 */
export default function Home() {
  const providers = Object.keys(PROVIDER_LABELS) as ProviderId[];

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-16">
      <p className="text-sm font-medium tracking-wide text-zinc-500 uppercase">
        ModelMeter by Meterline
      </p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">
        ModelMeter
      </h1>
      <p className="mt-4 text-lg text-zinc-600 dark:text-zinc-400">
        Most teams pick one LLM at launch and never revisit it. Describe
        your workload and see what you spend today, which cheaper models
        would do the same job, and what caching, batch pricing and routing
        would save you — in about a minute, no login.
      </p>
      <p className="mt-3 text-sm text-zinc-500">
        Workload form and results are being built this week. Prices below
        were checked against official pricing pages on {PRICING_CHECKED_ON}.
      </p>

      {providers.map((provider) => (
        <section key={provider} className="mt-10">
          <h2 className="text-lg font-medium">{PROVIDER_LABELS[provider]}</h2>
          <ul className="mt-3 divide-y divide-zinc-200 dark:divide-zinc-800">
            {MODELS.filter((m) => m.provider === provider).map((m) => (
              <li
                key={m.id}
                className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm"
              >
                <span>
                  {m.name}{" "}
                  <span className="text-zinc-500">· tier {m.tier}</span>
                </span>
                <span className="font-mono text-zinc-600 dark:text-zinc-400">
                  ${m.inputPerMTok} in / ${m.outputPerMTok} out per 1M tokens
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
