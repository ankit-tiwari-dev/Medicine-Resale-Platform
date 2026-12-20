import LandingSectionTitle from "./LandingSectionTitle";

// The real medicine lifecycle (docs/flows.md): pending -> verified ->
// pickup_assigned -> collected -> listed -> sold.
const STEPS = [
  {
    title: "Upload a photo",
    text: "The seller photographs the box or strip. The pickup address comes from their profile.",
  },
  {
    title: "AI reads the label",
    text: "A vision model reads the name, batch, expiry and MRP. Anything that isn't a medicine, or expires within 30 days, is refused.",
  },
  {
    title: "Admin verifies",
    text: "An admin checks the details and approves the listing, or rejects it with a reason.",
  },
  {
    title: "Rider picks it up",
    text: "A KYC-verified rider collects the medicine and uploads a photo as proof. The seller's wallet is credited once the pickup is approved.",
  },
  {
    title: "Listed, then sold",
    text: "Buyers can now find it in the catalogue, priced at 70% of MRP, and pay for it through Razorpay.",
  },
];

const LandingHowItWorks = () => {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="bg-muted scroll-mt-16">
      <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24">
        <LandingSectionTitle
          id="how-title"
          title="How a medicine gets listed"
          lead="Five steps, three people and one AI check. A medicine shows up for buyers only after all of them."
        />

        <ol className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-5 lg:gap-6">
          {STEPS.map((step, i) => (
            <li key={step.title} className="relative border-t border-border pt-5 flex gap-5 sm:block">
              <span
                aria-hidden="true"
                className="absolute -top-px left-0 h-px w-12 lp-grad-bg"
              />
              <span className="block shrink-0 w-10 sm:w-auto font-serif text-3xl font-semibold leading-none lp-grad-text">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="sm:mt-3 font-sans text-base font-semibold leading-snug text-foreground">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
};

export default LandingHowItWorks;
