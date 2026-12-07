// What the build menu offers for a position. Pure.
import { upgradeCost, sellValue } from '../sim/sim.js';

const DEFENSES = {
  rifle: { name: 'Rifleman', note: 'Long range. Slow, hits hard.' },
  mg: { name: 'Machine gun', note: 'Medium range. Rapid fire.' },
  molotov: { name: 'Molotov', note: 'Short range. Sets the street on fire.' },
};

// `defense` is what stands on the position, or null.
export function menuFor(defense, money, config) {
  if (!defense) {
    const options = Object.entries(DEFENSES).map(([type, { name, note }]) => {
      const { cost } = config.DEFENSE[type];
      return { type, name, note, cost, can: money >= cost };
    });
    return { kind: 'build', options };
  }
  const { type, level } = defense;
  const cost = upgradeCost(defense, config);
  return {
    kind: 'defense',
    type,
    name: DEFENSES[type].name,
    level,
    maxLevel: config.LEVEL_MULT.length,
    range: config.DEFENSE[type].range,
    upgrade: cost === null ? null : { cost, can: money >= cost },
    sell: sellValue(defense, config),
  };
}
