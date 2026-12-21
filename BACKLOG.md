# Backlog

Ideas and follow-ups not in the first version. Newest at the bottom.

- Saved wheels: name the current wheel and keep up to 10, one click to load (new storage key and ADR).
- Weighted options (`dishes x2`), parsed by the option bar.
- A synthesised tick while spinning and a sting on the result, with volume and mute (Web Audio, no audio files).
- Service-worker update prompt (`SwUpdate.versionUpdates`) instead of picking up a new version on the next visit.
- Trusted Types (`require-trusted-types-for 'script'`) once the Angular service-worker registration is confirmed to
  work under it.
- Live-site check after each deploy (as in chronograph's `check-pages.sh`): fetch the deployed index, manifest and
  `ngsw-worker.js` and compare hashes with the build.
- Trojan Source (bidi character) scan in team-gates, as in chronograph.
- Cross-browser e2e (Firefox, WebKit) on a schedule.
