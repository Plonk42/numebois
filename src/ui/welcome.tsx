import { named } from '../core/name';
import { Plume } from './character';

/** Right after the first name, on a new game only: Plume says in three lines what the game is. */
export function Welcome({ name, onDone }: { name: string; onDone(): void }) {
  return (
    <section id="welcome" class="card" aria-live="polite">
      <Plume mood="talk" />
      <p class="praise">{named('Bienvenue !', name)}</p>
      <ul class="lines">
        <li>Chaque bonne réponse te donne une feuille.</li>
        <li>Avec tes feuilles, ton paysage grandit.</li>
        <li>Si tu hésites, je te montre comment faire.</li>
      </ul>
      <div class="actions">
        <button type="button" class="next" onPointerDown={onDone}>
          C’est parti !
        </button>
      </div>
    </section>
  );
}
