import type { SavedWheel } from './saved-wheel';

function starter(name: string, labels: readonly string[]): SavedWheel {
  return { name, options: labels.map((label) => ({ label, weight: 1, paused: false })) };
}

/** Ready-made wheels, for trying the app or starting a list from. They ship with it and are never stored by name. */
export const STARTER_WHEELS: readonly SavedWheel[] = [
  starter('Dinner', ['Pizza', 'Tacos', 'Sushi', 'Pasta', 'Curry', 'Stir-fry']),
  starter('Chores', ['Dishes', 'Laundry', 'Vacuuming', 'Bins', 'Cooking', 'Bathroom']),
  starter('Yes or no', ['Yes', 'No']),
];
