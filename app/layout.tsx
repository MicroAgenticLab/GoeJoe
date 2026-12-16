import type { Metadata } from "next";
import "@fontsource-variable/inter/wght.css";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
export const metadata: Metadata = {
  title: "GeoIntel | Location explorer",
  description:
    "Find the right place for your next business with Overture Maps location intelligence in Austin.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
