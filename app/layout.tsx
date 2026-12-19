import type { Metadata } from "next";
import "@fontsource-variable/inter/wght.css";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import "./station.css";
export const metadata: Metadata = {
  title: "GeoJeo | Location explorer",
  description:
    "Find the right place for your next business with Overture Maps location intelligence across supported cities.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
