/**
 * The parent's trial (#219), on every screen: a frame around the game and its name hanging from
 * the top, over nothing to touch. The way back is in the parent menu.
 */
export function TrialBanner() {
  return (
    <div id="trial" aria-hidden="true">
      <p>Essai : rien n’est enregistré</p>
    </div>
  );
}
