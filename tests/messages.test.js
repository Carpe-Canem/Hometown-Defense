import test from 'node:test';
import assert from 'node:assert/strict';
import { messageFor } from '../src/messages.js';

const TEXT = {
  NO_STREET_NEAR: 'No streets near here. Pick another spot.',
  TOO_SHORT: 'The streets here are too short for a game. Pick another spot.',
  MAP_DATA_UNAVAILABLE: 'The map service is busy. Try again.',
  NOT_FOUND: "Couldn't find that. Try a zip code or a nearby street.",
  SEARCH_UNAVAILABLE: "Search isn't available right now. Move the map instead.",
  LOCATION_UNAVAILABLE: "Location isn't available. Search or move the map instead.",
  NO_COVERAGE: 'Satellite imagery covers the lower 48 United States only.',
  PICTURE_FAILED: "The satellite picture didn't load. Playing on the plain map.",
};

test('every failure has its exact message', () => {
  for (const [code, text] of Object.entries(TEXT)) assert.equal(messageFor(code), text);
});

test('anything else gets the general message', () => {
  for (const code of ['whatever', undefined, 'toString']) {
    assert.equal(messageFor(code), 'Something went wrong. Try again.');
  }
});
