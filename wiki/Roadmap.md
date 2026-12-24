# Roadmap

What is planned for 2027, about one group of features a month. These are plans, not promises: the order can change, and a feature that doesn't work out is dropped.

The details are in the repository: [the 2027 roadmap](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/plans/roadmap-2027.md) has the reasons and limits, and [BACKLOG.md](https://github.com/dirkharrington/wheelofmisfortune/blob/main/BACKLOG.md) has every planned pull request and the rules for building it.

## The year

| Month | Group | What you get |
|---|---|---|
| January | 8. Spanish | The whole app in Spanish or English. It follows your browser, or your choice |
| February | 9. Firm ground | A proper icon on the iPhone home screen, a version number in the app, and fixes from tests on real devices |
| March | 10. New saved data | Many more options on a wheel (up to 200 is the aim), search in the list, and one file to back up and restore everything |
| April | 11. Fairer turns | Results for each wheel, taking back a result that didn't count, and an optional mode in which winning lowers your chance next time |
| May | 12. Everyday use | Switching wheels faster, matching two wheels such as people and chores, and sharing a result |
| June | Upkeep | Upgrades, and a look back at the plan |
| July | 13. Big draws | Names from a text or CSV file, prize draws with reserves, and results as CSV |
| August | 14. Stream view | A colour for each option, a title for the wheel, and a view with only the wheel and the winner, for OBS |
| September | 15. Proof of a fair draw | A record that lets anyone check a draw. A short trial decides whether it gets built |
| October | Upkeep | A second round on real devices, and fixes |
| November | 16. Open slot | Chosen in October, from what people ask for |
| December | Upkeep | And the plan for 2028 |

**Group 8 is live** ([design](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0011-spanish.md)), in [release 1.0.0](https://github.com/dirkharrington/wheelofmisfortune/releases/tag/release/1.0.0). A fluent reader still has to check the Spanish; corrections follow. Each group from here on ends with a release. **Group 9 is next** ([plan](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/plans/group-9.md)). The later groups still need a design, which can change what they hold.

## Why this order

- **Text first.** Spanish moves every text into one place, so that later features don't have to be done twice.
- **Saved data changes once.** March's new format makes room for everything after it.
- **Home before events.** Features for family and friends come first, then those for events and streams.
- **The riskiest comes last,** so it can be dropped without holding up the rest.

## What stays the same

The app stays free of accounts, servers and tracking. Your wheels stay in your browser, and the files and links you make today keep working.

**Not planned:** accounts, cloud sync, live shared wheels and pictures on slices.

Have an idea, or a wish for November? [Open an issue](https://github.com/dirkharrington/wheelofmisfortune/issues).
