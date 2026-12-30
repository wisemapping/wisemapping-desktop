import { afterEach, expect, test, vi } from 'vitest';
import { findNewVersion, isNewer, leaveForLater } from '../../src/updates/newVersion';

const answer = (body: unknown, status = 200) =>
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify(body), { status }));

afterEach(() => sessionStorage.clear());

test.each([
    ['0.6.2', '0.6.1', true],
    ['0.10.0', '0.9.9', true],
    ['1.0.0', '0.99.99', true],
    ['0.6.1', '0.6.1', false],
    ['0.6.0', '0.6.1', false],
    ['0.5.9', '0.6.1', false],
    ['0.7.0', '0.7.0-1', false],
    ['0.7.0-1', '0.6.1', false],
    [undefined, '0.6.1', false],
    ['<b>9</b>', '0.6.1', false],
])('%s after %s: %s', (other, version, expected) => expect(isNewer(other, version)).toBe(expected));

test('it is asked once until the app is opened again, and left for later', async () => {
    const asked = answer({ version: '99.0.0' });
    expect(await findNewVersion()).toBe('99.0.0');
    expect(await findNewVersion()).toBe('99.0.0');
    leaveForLater();
    expect(await findNewVersion()).toBeNull();
    expect(asked).toHaveBeenCalledTimes(1);
    sessionStorage.clear();
    expect(await findNewVersion()).toBe('99.0.0');
});

test('without an answer there is no message, and it is asked again', async () => {
    const asked = answer({}, 500);
    expect(await findNewVersion()).toBeNull();
    asked.mockRejectedValue(new TypeError('no network'));
    expect(await findNewVersion()).toBeNull();
    answer({ version: '99.0.0' });
    expect(await findNewVersion()).toBe('99.0.0');
});
