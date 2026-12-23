import { describe, expect, it, vi } from 'vitest';
import { serviceWorkerScript } from './service-worker-script';

describe('serviceWorkerScript', () => {
  it('is the plain file name in a browser without Trusted Types', () => {
    expect(serviceWorkerScript({})).toBe('ngsw-worker.js');
  });

  it('comes from its own policy, which answers with that one file whatever it is asked for', () => {
    const trusted = { trusted: true };
    const createPolicy = vi.fn((_name: string, rules: { createScriptURL: () => string }) => ({
      createScriptURL: () => {
        expect(rules.createScriptURL()).toBe('ngsw-worker.js');
        return trusted;
      },
    }));
    expect(serviceWorkerScript({ trustedTypes: { createPolicy } })).toBe(trusted);
    expect(createPolicy.mock.calls.map(([name]) => name)).toEqual(['wom-service-worker']);
  });

  it('falls back to the file name when the browser refuses the policy', () => {
    const createPolicy = () => {
      throw new TypeError('refused');
    };
    expect(serviceWorkerScript({ trustedTypes: { createPolicy } })).toBe('ngsw-worker.js');
  });
});
