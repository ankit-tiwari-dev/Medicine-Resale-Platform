import { useEffect, useState } from "react";
import { getHealthStatus } from "../../api/systemApi";
import { browseMedicines } from "../../api/medicineApi";
import LandingHero from "../../components/landing/LandingHero";
import LandingAboutSection from "../../components/landing/LandingAboutSection";
import FeaturedMedicinesSection from "../../components/landing/FeaturedMedicinesSection";
import LandingHowItWorks from "../../components/landing/LandingHowItWorks";
import LandingSafetySection from "../../components/landing/LandingSafetySection";
import "../../components/landing/landing.css";

const LandingPage = () => {
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthStatus, setHealthStatus] = useState(null);
  const [healthError, setHealthError] = useState("");

  const [medicinesLoading, setMedicinesLoading] = useState(true);
  const [medicines, setMedicines] = useState([]);
  const [medicinesError, setMedicinesError] = useState("");

  useEffect(() => {
    const fetchLandingData = async () => {
      setHealthLoading(true);
      setMedicinesLoading(true);
      setHealthError("");
      setMedicinesError("");

      // allSettled: a failing health check must not hide medicines that loaded fine, and vice versa.
      const [healthResult, medicinesResult] = await Promise.allSettled([
        getHealthStatus(),
        browseMedicines({ status: "listed", limit: 8 })
      ]);

      if (healthResult.status === "fulfilled") {
        setHealthStatus(healthResult.value?.data || null);
      } else {
        setHealthError("Health endpoint unavailable");
      }

      if (medicinesResult.status === "fulfilled") {
        setMedicines(medicinesResult.value?.data?.data || []);
      } else if (medicinesResult.reason?.response?.status === 401) {
        setMedicinesError("Session expired. Please sign in again.");
      } else {
        setMedicinesError("Unable to fetch featured medicines at the moment.");
      }

      setHealthLoading(false);
      setMedicinesLoading(false);
    };

    fetchLandingData();
  }, []);

  return (
    <div className="lp">
      <LandingHero healthStatus={healthStatus} healthLoading={healthLoading} healthError={healthError} />
      <LandingHowItWorks />
      <FeaturedMedicinesSection medicines={medicines} loading={medicinesLoading} error={medicinesError} />
      <LandingSafetySection />
      {/* App purpose and Google data use: required on the home page for Google OAuth verification. */}
      <LandingAboutSection />
    </div>
  );
};

export default LandingPage;

