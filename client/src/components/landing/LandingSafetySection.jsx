import { CalendarCheck, Camera, ShieldCheck, LockKeyhole } from "lucide-react";
import LandingSectionTitle from "./LandingSectionTitle";

// Only checks the server really performs (see docs/flows.md).
const CHECKS = [
  {
    icon: ShieldCheck,
    title: "An admin reviews every upload",
    text: "Nothing is listed on the seller's word alone. Changing a medicine's name, expiry or batch sends it back for review.",
  },
  {
    icon: CalendarCheck,
    title: "Expiry is checked at upload",
    text: "Medicines that expire in under 30 days are refused, and so is anything the AI doesn't recognise as a medicine.",
  },
  {
    icon: Camera,
    title: "Pickup comes with photo proof",
    text: "Riders work only after an admin approves their KYC. The assigned rider photographs the medicine when collecting it.",
  },
  {
    icon: LockKeyhole,
    title: "Payments are verified on the server",
    text: "Buyers pay through Razorpay. An order counts as paid only after the server checks Razorpay's HMAC-SHA256 signature.",
  },
];

const LandingSafetySection = () => {
  return (
    <section aria-labelledby="safety-title" className="bg-muted">
      <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24 grid gap-10 lg:grid-cols-[1fr_1.6fr] lg:gap-16">
        <LandingSectionTitle
          id="safety-title"
          title="Checked at every step"
          lead="A medicine passes through a seller, an AI check, an admin and a rider before it reaches you. This is what gets checked on the way."
        />

        <ul className="grid gap-4 sm:grid-cols-2">
          {CHECKS.map(({ title, text, ...check }) => {
            const Icon = check.icon;
            return (
              <li key={title} className="rounded-xl border border-border bg-card p-6">
                <span className="grid h-10 w-10 place-items-center rounded-lg border border-border text-foreground">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <h3 className="mt-4 font-sans text-base font-semibold leading-snug text-foreground">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};

export default LandingSafetySection;
