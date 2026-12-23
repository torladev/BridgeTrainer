import { describe, expect, it } from 'vitest';
import { type Screen, nextStack } from './nav';

const walk = (...views: Screen['view'][]) =>
  views.reduce<Screen[]>((s, view) => nextStack(s, { view }), [{ view: 'home' }]).map((s) => s.view);

describe('tilbake-knappen', () => {
  it('går oppover fra en leksjon til lista og hjem', () => expect(walk('lessons', 'lesson')).toEqual(['home', 'lessons', 'lesson']));
  it('går fra budgivning og spill rett hjem', () => expect(walk('bid', 'play')).toEqual(['home', 'play']));
  it('går fra gjennomgangen til historikken når den ble åpnet derfra', () => expect(walk('history', 'review')).toEqual(['home', 'history', 'review']));
  it('samler ikke opp gamle hender', () => expect(walk('bid', 'play', 'review', 'bid', 'play', 'review')).toEqual(['home', 'play', 'review']));
  it('hjem er alltid nederst', () => expect(walk('puzzles', 'puzzle', 'home')).toEqual(['home']));
});
