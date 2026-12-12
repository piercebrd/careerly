import "@fontsource-variable/manrope";
import "@fontsource-variable/source-serif-4";
import "./globals.css";
export const metadata = {
  title: "Careerly · Espace de candidature",
  description: "Recherches, candidatures et documents en équipe",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
