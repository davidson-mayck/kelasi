import Link from "next/link";

export default function Interdit() {
  return (
    <>
      <h1>Accès refusé</h1>
      <p>Votre compte ne permet pas d&apos;ouvrir cette page.</p>
      <Link className="bouton" href="/admin">
        Retour au tableau de bord
      </Link>
    </>
  );
}
