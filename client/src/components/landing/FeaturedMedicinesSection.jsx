import { Link } from "react-router-dom";
import { ArrowRight, PackageOpen, WifiOff } from "lucide-react";
import MedicineCard from "../common/MedicineCard";
import LandingSectionTitle from "./LandingSectionTitle";

const SkeletonCard = () => (
  <div className="h-[430px] rounded-xl border border-border bg-muted animate-pulse motion-reduce:animate-none" />
);

const StateBox = ({ title, children, role, ...props }) => {
  const Icon = props.icon;
  return (
    <div role={role} className="flex flex-col items-center text-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-12">
      <span className="grid h-11 w-11 place-items-center rounded-full border border-border text-muted-foreground">
        <Icon size={20} aria-hidden="true" />
      </span>
      <p className="font-semibold text-foreground">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{children}</p>
    </div>
  );
};

const FeaturedMedicinesSection = ({ medicines, loading, error }) => {
  return (
    <section aria-labelledby="listings-title">
      <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <LandingSectionTitle
            id="listings-title"
            title="Verified listings"
            lead="Medicines that have cleared every step, straight from the catalogue."
          />
          <Link to="/browse" className="lp-link text-sm text-foreground self-start md:self-auto py-2">
            Browse all medicines
            <ArrowRight size={16} className="lp-arrow" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6" aria-busy="true">
            {Array.from({ length: 4 }).map((_, index) => (
              <SkeletonCard key={`skeleton-${index}`} />
            ))}
          </div>
        ) : null}

        {!loading && error ? (
          <StateBox icon={WifiOff} title="Listings couldn't load" role="alert">
            {error}
          </StateBox>
        ) : null}

        {!loading && !error && medicines.length === 0 ? (
          <StateBox icon={PackageOpen} title="No verified listings yet">
            New medicines appear here once an admin has approved their pickup.
          </StateBox>
        ) : null}

        {!loading && !error && medicines.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {medicines.map((medicine) => (
              <div key={medicine._id} className="lp-lift rounded-xl">
                <MedicineCard medicine={medicine} />
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
};

export default FeaturedMedicinesSection;
