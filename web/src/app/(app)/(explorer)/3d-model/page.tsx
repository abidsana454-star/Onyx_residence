import type { Metadata } from "next";
import { project } from "@/config/brand";
import ModelPage from "@/views/ModelPage";

export const metadata: Metadata = {
  title: `3D Model — ${project.name}`,
  description: `Rotate and zoom the full 3D model of ${project.name}.`,
  alternates: { canonical: "/3d-model" },
};

export default function Page() {
  return <ModelPage />;
}
