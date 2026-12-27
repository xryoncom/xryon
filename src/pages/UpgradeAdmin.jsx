import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import DeveloperCard from "../components/xyron/DeveloperCard";

// Public page (no sign-in needed): the developer's profile and contact buttons.
export default function UpgradeAdmin() {
  return (
    <div className="min-h-dvh bg-[#0b0b10] px-4 pb-10 pt-6 text-white">
      <Link to="/settings" className="inline-flex items-center gap-2 text-sm text-neutral-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" />
        Back to settings
      </Link>
      <h1 className="mt-6 text-center font-display text-2xl tracking-tight">Upgrade admin</h1>
      <div className="mt-6">
        <DeveloperCard />
      </div>
    </div>
  );
}
