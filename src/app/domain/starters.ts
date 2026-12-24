import type { WheelOption } from './options';

/** In the order shown. */
const STARTER_IDS = ['dinner', 'chores', 'yes-no'] as const;

export type StarterId = (typeof STARTER_IDS)[number];

export interface StarterWheel {
  readonly id: StarterId;
  readonly name: string;
  readonly options: readonly WheelOption[];
}

/** What the catalogue holds for each. */
export type StarterTexts = Readonly<
  Record<StarterId, { readonly name: string; readonly options: readonly string[] }>
>;

/** Ready-made wheels, for trying the app or starting a list from. They ship with it and are never stored by name. */
export function starterWheels(texts: StarterTexts): readonly StarterWheel[] {
  return STARTER_IDS.map((id) => ({
    id,
    name: texts[id].name,
    options: texts[id].options.map((label) => ({ label, weight: 1, paused: false })),
  }));
}
