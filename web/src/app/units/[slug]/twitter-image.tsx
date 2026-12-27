// X / Twitter uses the same card as Open Graph (P5 day 91).
import OgImage, { generateStaticParams as ogParams } from "./opengraph-image";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Onyx Renders — apartment details";
export const revalidate = 60;
export const generateStaticParams = ogParams;
export default OgImage;
