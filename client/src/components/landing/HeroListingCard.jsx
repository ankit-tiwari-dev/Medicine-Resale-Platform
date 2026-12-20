import { Check } from "lucide-react";
import { AppLogo } from "../common/AppLogo";

// An example listing, drawn with the same pieces the app uses, to show what a
// medicine goes through before buyers can see it. Values are illustrative.
const FIELDS = [
  ["Name", "Pantoprazole 40 mg"],
  ["Batch", "PT24117"],
  ["Expiry", "Sep 2027"],
  ["MRP", "₹90"],
];

const STEPS = [
  { label: "Photo uploaded", by: "Seller" },
  { label: "Label read by AI", by: "Name, batch, expiry, MRP" },
  { label: "Verified", by: "Admin" },
  { label: "Collected with photo proof", by: "Rider" },
  { label: "Listed for sale", by: "Seller wallet credited" },
];

// The steps tick off one after another on load (CSS in landing.css).
const STEP_DELAY = 350;
const START = 600;
const delay = (i) => ({ "--lp-delay": `${START + i * STEP_DELAY}ms` });

const BlisterThumb = () => (
  <div
    aria-hidden="true"
    className="relative h-16 w-20 shrink-0 rounded-lg border border-border bg-muted p-2 grid grid-cols-4 grid-rows-2 gap-1.5"
  >
    {Array.from({ length: 8 }).map((_, i) => (
      <span
        key={i}
        className="rounded-full bg-foreground/10 border border-foreground/10"
      />
    ))}
  </div>
);

const HeroListingCard = () => {
  return (
    <div className="relative w-full max-w-[440px] mx-auto lg:mr-0">
      <div className="rounded-2xl border border-border bg-card text-card-foreground shadow-[0_24px_60px_-28px_rgba(0,0,0,0.35)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-border">
          <AppLogo size="sm" />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-foreground">
            <span className="h-1.5 w-1.5 rounded-full lp-grad-bg" />
            Listed
          </span>
        </div>

        {/* Product */}
        <div className="flex items-center gap-4 px-5 pt-5">
          <BlisterThumb />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">Gastro · strip of 15</p>
            <p className="font-serif text-lg font-semibold leading-tight truncate">Pantoprazole 40 mg</p>
            <p className="mt-1 text-sm text-muted-foreground">
              <span className="text-base font-bold text-foreground">₹63</span>
              <span className="ml-2 line-through">₹90</span>
              <span className="ml-2">70% of MRP</span>
            </p>
          </div>
        </div>

        {/* Fields read from the label */}
        <dl className="mx-5 mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border text-sm">
          {FIELDS.map(([k, v]) => (
            <div key={k} className="bg-card px-3 py-2">
              <dt className="text-[11px] text-muted-foreground">{k}</dt>
              <dd className="font-mono text-[12px] sm:text-[13px] text-foreground break-words">{v}</dd>
            </div>
          ))}
        </dl>

        {/* Status timeline */}
        <ol className="relative px-5 pt-5 pb-5 space-y-3">
          <span aria-hidden="true" className="absolute left-[31px] top-7 bottom-8 w-px bg-border" />
          <span
            aria-hidden="true"
            className="lp-progress absolute left-[31px] top-7 bottom-8 w-px lp-grad-bg-v"
            style={{ "--lp-delay": `${START}ms`, "--lp-duration": `${STEP_DELAY * (STEPS.length - 1)}ms` }}
          />
          {STEPS.map((step, i) => {
            const last = i === STEPS.length - 1;
            return (
              <li key={step.label} className="lp-step relative flex items-center gap-3" style={delay(i)}>
                <span
                  style={delay(i)}
                  className={`lp-tick relative z-10 grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full ${
                    last ? "lp-grad-bg lp-on-grad" : "bg-foreground text-background"
                  }`}
                >
                  <Check size={13} strokeWidth={3} />
                </span>
                <span className="min-w-0 flex-1 flex items-baseline justify-between gap-3">
                  <span className={`text-sm ${last ? "font-semibold" : "font-medium"} text-foreground`}>{step.label}</span>
                  <span className="hidden sm:inline text-xs text-muted-foreground text-right truncate">{step.by}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};

export default HeroListingCard;
