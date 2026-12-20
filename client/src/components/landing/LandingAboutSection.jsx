import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import LandingSectionTitle from "./LandingSectionTitle";

/*
 * Google OAuth verification needs the home page to state the app's purpose,
 * which Google data it uses and why, and to link the Privacy Policy and Terms.
 * Keep this section, and those links, visible on "/".
 */
const GOOGLE_DATA = [
  {
    term: "Email address",
    use: "Identifies your MedAImart account, links it to your listings and orders, and is where order updates are sent.",
  },
  {
    term: "Name and profile photo",
    use: "Shown on your buyer, seller or rider dashboard so the account is recognisably yours.",
  },
];

const linkClass = "text-foreground underline underline-offset-2 hover:opacity-70 transition-opacity";

const LandingAboutSection = () => {
  return (
    <section id="about" aria-labelledby="about-title" className="scroll-mt-16">
      <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24 grid gap-10 lg:grid-cols-2 lg:gap-16">
        <div className="space-y-5">
          <LandingSectionTitle id="about-title" title="About MedAImart and your data" />
          <p className="text-base leading-relaxed text-muted-foreground">
            <strong className="font-semibold text-foreground">MedAImart</strong> is a peer-to-peer web app for
            reselling unused, unexpired medicines. Sellers list medicines they no longer need, buyers browse
            verified listings and pay securely, and registered riders collect each item before it is sold.
            Sellers are paid into an in-app wallet.
          </p>
          <p className="text-base leading-relaxed text-muted-foreground">
            MedAImart runs at{" "}
            <a href="https://medaimart.vercel.app" className={linkClass}>
              medaimart.vercel.app
            </a>
            . You can create an account with an email and password, or sign in with Google.
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            MedAImart is not a pharmacy and does not give medical advice. It is a technology platform that connects
            buyers and sellers. By using it you agree to the{" "}
            <Link to="/terms" className={linkClass}>
              Terms of Service
            </Link>{" "}
            and the{" "}
            <Link to="/privacy" className={linkClass}>
              Privacy Policy
            </Link>
            .
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
          <h3 className="font-sans text-lg font-semibold text-foreground">Signing in with Google</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            If you choose Google sign-in, MedAImart uses Google OAuth and receives only your basic profile:
          </p>

          <dl className="mt-5 divide-y divide-border border-y border-border">
            {GOOGLE_DATA.map(({ term, use }) => (
              <div key={term} className="py-4 sm:grid sm:grid-cols-[11rem_1fr] sm:gap-4">
                <dt className="text-sm font-semibold text-foreground">{term}</dt>
                <dd className="mt-1 sm:mt-0 text-sm leading-relaxed text-muted-foreground">{use}</dd>
              </div>
            ))}
          </dl>

          <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
            MedAImart never reads or changes your Google files and never posts on your behalf. The Privacy Policy
            explains how this data is stored and protected.
          </p>

          <Link to="/privacy" className="lp-link mt-5 text-sm text-foreground py-2">
            Read the Privacy Policy
            <ArrowRight size={16} className="lp-arrow" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
};

export default LandingAboutSection;
