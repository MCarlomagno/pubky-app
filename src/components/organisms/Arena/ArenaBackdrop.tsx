import { cn } from '@/libs/utils/utils';
import styles from './Arena.module.css';
import { ArenaParticles } from './ArenaParticles';

/** Shared decorative rings and particles; inherits the surrounding Arena color. */
export function ArenaBackdrop() {
  return (
    <div className={styles.bowl} aria-hidden="true" data-testid="arena-orbits">
      <div className={styles.orbitField}>
        <span className={styles.atmosphere} />
        <span className={cn(styles.orbit, styles.orbitFront)} data-orbit="front">
          <span className={styles.orbitParticle} />
        </span>
        <span className={cn(styles.orbit, styles.orbitCrossOne)} data-orbit="cross-one">
          <span className={styles.orbitParticle} />
        </span>
        <span className={cn(styles.orbit, styles.orbitCrossTwo)} data-orbit="cross-two">
          <span className={styles.orbitParticle} />
        </span>
      </div>
      <ArenaParticles />
    </div>
  );
}
