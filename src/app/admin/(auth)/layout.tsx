import type { Metadata } from "next";

export const metadata: Metadata = { title: "Espace de gestion", robots: { index: false, follow: false } };

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="drapeau" aria-hidden />
      <main className="auth">
        <div className="auth__carte">
          <p className="auth__marque">
            KELASI <span>Espace de gestion</span>
          </p>
          {children}
        </div>
      </main>
    </>
  );
}
