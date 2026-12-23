# ADR 0003: Fair spins

- Status: **Accepted** (2026-12-21, by the user)
- Date: 2026-12-21
- Extended by ADR 0006: weighted draws

## Context

A decision wheel is only useful if people trust it. A spin that decides the winner from where an animation happens to
stop depends on timing and easing, and `Math.random() * n` is not uniform for every n.

## Decision

1. The winner is chosen first: `randomIndex(n)` draws 32-bit values from `crypto.getRandomValues` and rejects values at
   or above the largest multiple of n below 2^32, then takes the remainder. Every option has exactly 1/n chance.
2. A second draw picks where inside the winning slice the pointer lands (up to 40% of the slice either side of its
   centre), so spins don't all stop dead centre.
3. The rotation is computed to land the pointer there after 5 extra full turns (`targetRotation`), and the CSS
   transition only animates to it. `indexAtPointer(rotation)` must give back the winner; a unit test checks this for
   every slice count from 2 to 24.
4. With `prefers-reduced-motion: reduce` the transition time is 0 and the result is announced at once.

## Consequences

The random source is injected (`Platform.fillRandom`), so tests are deterministic.
