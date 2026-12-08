import Link from "next/link";

export default function Introuvable() {
  return (
    <section className="conteneur section">
      <h1>Page introuvable</h1>
      <p>
        Cette page n&apos;existe pas ou a été déplacée. <Link href="/etablissements">Revenir aux établissements</Link>
      </p>
    </section>
  );
}
