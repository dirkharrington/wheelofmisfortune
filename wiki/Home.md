# Wheel of Misfortune

A decision wheel for the desktop that also works on phones. Type the options, press Space, and let fate decide who takes out the trash. Draw several, make teams, show it full screen, pick its colours, share a list by link or QR code, see who wins most, and use it offline, in English or Spanish. It remembers your wheel and needs no account.

**[Open the app](https://dirkharrington.github.io/wheelofmisfortune/)** · [Source code](https://github.com/dirkharrington/wheelofmisfortune)

![The wheel with six chores on the left; the option bar, option list, starter wheels and the buttons to copy a link and show a QR code on the right](images/app-desktop.png)

## Find what you need

| I want to… | Go to |
|---|---|
| Use the app | [User guide](User-Guide) |
| Fix a problem or get a quick answer | [FAQ and troubleshooting](FAQ-and-Troubleshooting) |
| Understand how it is built | [Architecture](Architecture) |
| See the classes and how they connect | [Class diagrams](Class-Diagrams) |
| Follow what happens during a spin, a save or an update | [Sequence diagrams](Sequence-Diagrams) |
| Know why spins are fair | [Domain logic](Domain-Logic) |
| Set up the project and make a change | [Development](Development), then [Contributing](Contributing) |
| Know how it is tested, shipped and secured | [Testing](Testing), [CI and deployment](CI-and-Deployment), [Security](Security) |

## At a glance

| | |
|---|---|
| **Type** | Frontend-only installable web app (PWA): no backend, no accounts, no calls to other sites |
| **Stack** | Angular 22 (standalone components, signals, zoneless), TypeScript 6, Angular service worker |
| **Tests** | Vitest with a 100% coverage gate, Playwright with axe, `node --test` policy tests |
| **Hosting** | GitHub Pages, deployed on every merge to `main` |
| **Security baseline** | OWASP ASVS 4.0.3 Level 1 |

The wiki explains the project. When it disagrees with the repository, the repository is right: see the [contracts](https://github.com/dirkharrington/wheelofmisfortune/tree/main/contracts) and [decision records](https://github.com/dirkharrington/wheelofmisfortune/tree/main/docs/adr).
