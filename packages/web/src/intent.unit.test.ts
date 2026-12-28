import { describe, expect, test } from 'vitest';
import {
  buildContactReturnPath,
  INTENTS,
  buildIntentReturnPath,
  createIntentForRole,
  parseContactIntent,
  parseIntent,
  readContactIntentFromSearch,
  readIntentFromSearch,
  removeContactIntentFromUrl,
  removeIntentFromUrl,
  workspaceIntentForRole,
} from './intent';

describe('post-auth intent contract', () => {
  test('exposes exactly the six allowlisted workspace and creation intents', () => {
    expect(INTENTS.map((intent) => intent.id).sort()).toEqual([
      'buyer_workspace',
      'create_offer',
      'create_request',
      'create_service',
      'seller_workspace',
      'transporter_workspace',
    ]);
  });

  test.each([
    ['seller', 'seller_workspace', 'create_offer'],
    ['buyer', 'buyer_workspace', 'create_request'],
    ['transporter', 'transporter_workspace', 'create_service'],
  ] as const)('maps %s to its workspace and creation intents', (role, workspace, create) => {
    expect(workspaceIntentForRole(role)).toBe(workspace);
    expect(createIntentForRole(role)).toBe(create);
    expect(parseIntent(workspace)).toMatchObject({ role, creates: false });
    expect(parseIntent(create)).toMatchObject({ role, creates: true });
  });

  test.each([undefined, null, '', 'evil', 'seller', ' create_offer', 'CREATE_OFFER'])(
    'rejects non-allowlisted value %s',
    (value) => {
      expect(parseIntent(value)).toBeNull();
    }
  );

  test('rejects duplicate intents even when each value is allowlisted', () => {
    expect(readIntentFromSearch('?intent=create_offer&intent=create_request')).toEqual({
      present: true,
      intent: null,
    });
  });

  test('distinguishes an absent intent from an invalid one', () => {
    expect(readIntentFromSearch('?page=2')).toEqual({ present: false, intent: null });
    expect(readIntentFromSearch('?intent=../../admin')).toEqual({ present: true, intent: null });
  });

  test('builds only an allowlisted relative return path', () => {
    expect(buildIntentReturnPath('create_request')).toBe('/?intent=create_request');
  });

  test('removes every intent value while preserving other query values and the hash', () => {
    expect(
      removeIntentFromUrl(
        'https://example.test/?intent=create_offer&page=3&intent=evil&q=rice#listings'
      )
    ).toBe('/?page=3&q=rice#listings');
  });
});

describe('post-auth contact intent contract', () => {
  test.each([
    ['sell:offer_coconut_1', { mode: 'sell', listingId: 'offer_coconut_1' }],
    ['buy:request-123', { mode: 'buy', listingId: 'request-123' }],
    [
      'transport:8ba4f4a0-3dd4-4cf4-a134',
      { mode: 'transport', listingId: '8ba4f4a0-3dd4-4cf4-a134' },
    ],
  ])('parses allowlisted contact target %s', (value, expected) => {
    expect(parseContactIntent(value)).toEqual(expected);
  });

  test.each([
    undefined,
    null,
    '',
    'seller:offer_1',
    'sell:',
    'sell:../admin',
    'sell:offer:extra',
    `sell:${'a'.repeat(129)}`,
  ])('rejects invalid contact target %s', (value) => {
    expect(parseContactIntent(value)).toBeNull();
  });

  test('rejects duplicate contact targets and distinguishes absent from invalid', () => {
    expect(readContactIntentFromSearch('?contact=sell%3Aoffer_1&contact=buy%3Arequest_1')).toEqual({
      present: true,
      intent: null,
    });
    expect(readContactIntentFromSearch('?page=2')).toEqual({ present: false, intent: null });
    expect(readContactIntentFromSearch('?contact=../../admin')).toEqual({
      present: true,
      intent: null,
    });
  });

  test('builds and removes a local contact return path without disturbing other URL state', () => {
    expect(buildContactReturnPath('sell', 'offer_coconut_1')).toBe(
      '/?contact=sell%3Aoffer_coconut_1'
    );
    expect(
      removeContactIntentFromUrl(
        'https://example.test/?contact=sell%3Aoffer_1&page=3&contact=evil#listings'
      )
    ).toBe('/?page=3#listings');
  });

  test('keeps the exact marketplace search through the contact sign-in return', () => {
    expect(
      buildContactReturnPath(
        'buy',
        'request_coconut_1',
        '/?type=wanted&product=prod_coconut&area=ds_galle&page=2#listings'
      )
    ).toBe(
      '/?type=wanted&product=prod_coconut&area=ds_galle&page=2' +
        '&contact=buy%3Arequest_coconut_1#listings'
    );
  });
});
