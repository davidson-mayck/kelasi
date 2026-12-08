export default function AvisPositions({ placees, total }: { placees: number; total: number }) {
  if (placees >= total) return null;
  return (
    <p className="avis" role="status">
      {placees === 0
        ? `Les coordonnées GPS des ${total} établissements sont en cours de collecte : ils apparaîtront sur la carte dès leur intégration. La liste reste consultable.`
        : `${placees} établissements sur ${total} sont placés sur la carte. Les autres le seront dès réception de leurs coordonnées GPS.`}
    </p>
  );
}
