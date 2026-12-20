import { Link } from "react-router-dom";
import { AppLogo } from "../../components/common/AppLogo";

const NotFoundPage = () => {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-6 py-16 text-center">
      <Link to="/" aria-label="MedAImart home" className="mb-12 inline-flex">
        <AppLogo size="lg" />
      </Link>
      <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Error 404</p>
      <h1 className="mt-3 font-serif text-3xl sm:text-4xl font-bold text-foreground">Page not found</h1>
      <p className="mt-3 max-w-md text-sm sm:text-base text-muted-foreground leading-relaxed">
        The page you are looking for does not exist or has been moved.
      </p>
      <div className="mt-8 flex w-full max-w-xs sm:max-w-none flex-col sm:flex-row sm:justify-center items-stretch sm:items-center gap-3">
        <Link
          to="/"
          className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-6 text-xs font-bold uppercase tracking-widest text-primary-foreground transition-opacity hover:opacity-90"
        >
          Back to Home
        </Link>
        <Link
          to="/browse"
          className="inline-flex h-11 items-center justify-center rounded-xl border border-border bg-card px-6 text-xs font-bold uppercase tracking-widest text-foreground transition-colors hover:bg-muted"
        >
          Browse Medicines
        </Link>
      </div>
    </div>
  );
};

export default NotFoundPage;
