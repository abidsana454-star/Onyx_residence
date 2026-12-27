"use client";

import { useEffect } from "react";
import { useNavigate } from "@/lib/router";
import { LoadingScreen } from "@/components/states/LoadingScreen";

/** Preview of the branded loading screen; returns to the app after a few seconds or on click. */
export default function LoadingPreviewPage() {
  const navigate = useNavigate();
  useEffect(() => {
    const id = setTimeout(() => navigate("/masterplan"), 4000);
    return () => clearTimeout(id);
  }, [navigate]);
  return (
    <div onClick={() => navigate("/masterplan")}>
      <LoadingScreen />
    </div>
  );
}
