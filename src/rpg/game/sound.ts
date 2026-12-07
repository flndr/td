// The page's one Sound (src/rpg/audio, the sound agent's): unlocked on touches, attached to the running fight,
// fed once per drawn frame, and the interface's short sounds. The mute switch is a signal for the screens.
import { signal } from '@preact/signals';
import { createSound, type UiSound } from '../audio';
import type { FightApi } from '../sim';

const sound = createSound();
export const muted = signal(safe(() => sound.isMuted(), false));

function safe<T>(fn: () => T, fallback: T): T { try { return fn(); } catch { return fallback; } }

/** On every touch (the Sound makes it cheap and safe once unlocked): iOS starts audio only inside a gesture. */
export function unlockSound(): void { safe(() => sound.unlock(), undefined); }
export function attachSound(f: FightApi | null): void { safe(() => sound.attach(f), undefined); }
export function soundFrame(): void { safe(() => sound.frame(), undefined); }
export function ui(s: UiSound): void { safe(() => sound.ui(s), undefined); }
export function setMuted(m: boolean): void { safe(() => sound.setMuted(m), undefined); muted.value = safe(() => sound.isMuted(), m); }

/** Every button taps, unless it says data-snd="own" (it plays its own sound: buy, place, sell ...). Installed once. */
export function installTapSound(): void {
  document.addEventListener('pointerdown', unlockSound, { capture: true, passive: true });
  document.addEventListener('touchend', unlockSound, { capture: true, passive: true });
  document.addEventListener('click', (e) => {
    const b = (e.target as Element | null)?.closest?.('button');
    if (!b || b.getAttribute('data-snd') === 'own' || (b as HTMLButtonElement).disabled) return;
    ui(b.getAttribute('aria-disabled') === 'true' ? 'deny' : 'tap');
  }, { capture: true });
}
