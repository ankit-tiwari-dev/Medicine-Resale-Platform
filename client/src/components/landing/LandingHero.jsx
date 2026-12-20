import { useContext } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarCheck, CreditCard, Truck } from "lucide-react";
import { AuthContext } from "../../context/AuthContext";
import HeroListingCard from "./HeroListingCard";

const FACTS = [
  { icon: CalendarCheck, text: "At least 30 days to expiry" },
  { icon: Truck, text: "Collected by KYC-verified riders" },
  { icon: CreditCard, text: "Payments through Razorpay" },
];

// Staggered entrance on load (CSS in landing.css; off under prefers-reduced-motion).
const delay = (ms) => ({ "--lp-delay": `${ms}ms` });

const LandingHero = () => {
  // Read the context directly so the hero also renders outside AuthProvider (tests).
  const isAuthenticated = Boolean(useContext(AuthContext)?.isAuthenticated);
  const sellPath = isAuthenticated ? "/dashboard/upload-medicine" : "/register";

  return (
    <section aria-labelledby="hero-title" className="border-b border-border/60">
      <div className="max-w-7xl mx-auto px-6 py-14 sm:py-16 lg:py-20 lg:min-h-[min(calc(100svh-4rem),760px)] grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:gap-16 items-center">
        <div className="max-w-xl">
          <h1
            id="hero-title"
            className="lp-enter font-serif text-[2.5rem] leading-[1.08] sm:text-5xl lg:text-[3.5rem] font-semibold tracking-tight text-foreground"
            style={delay(50)}
          >
            Unused medicines, verified before they&apos;re resold.
          </h1>

          <p className="lp-enter mt-5 text-lg leading-relaxed text-muted-foreground" style={delay(130)}>
            Sell the medicines you no longer need, or buy them for less. AI reads every label, an admin
            verifies it and a rider collects it before anything goes on sale.
          </p>

          <div className="lp-enter mt-8 flex flex-col sm:flex-row gap-3" style={delay(210)}>
            <Link to="/browse" className="lp-btn lp-btn-primary">
              Start buying
              <ArrowRight size={16} className="lp-arrow" aria-hidden="true" />
            </Link>
            <Link to={sellPath} className="lp-btn lp-btn-secondary">
              Sell a medicine
            </Link>
          </div>

          <ul className="lp-enter mt-8 flex flex-col gap-2.5 text-sm text-muted-foreground" style={delay(290)}>
            {FACTS.map((fact) => {
              const Icon = fact.icon;
              return (
                <li key={fact.text} className="flex items-center gap-2.5">
                  <Icon size={16} className="text-foreground shrink-0" aria-hidden="true" />
                  {fact.text}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="lp-enter" style={delay(200)}>
          <HeroListingCard />
        </div>
      </div>
    </section>
  );
};

export default LandingHero;
