/** Angular's service worker, in the root of the build. */
const SCRIPT = 'ngsw-worker.js';

/** The part of the Trusted Types API used here; TypeScript's DOM types don't have it. */
interface TrustedTypesWindow {
  trustedTypes?: {
    createPolicy(
      name: string,
      rules: { createScriptURL: () => string },
    ): { createScriptURL(input: string): unknown };
  };
}

/**
 * The service worker's address, in the form that `require-trusted-types-for 'script'` demands (docs/security/csp.md).
 * Angular passes it to `register()` unchanged but only accepts a string, hence the cast. The policy ignores its input and
 * always answers with this one file, so it can't be used to load anything else.
 */
export function serviceWorkerScript(win: object): string {
  try {
    const policy = (win as TrustedTypesWindow).trustedTypes?.createPolicy('wom-service-worker', {
      createScriptURL: () => SCRIPT,
    });
    return policy ? (policy.createScriptURL(SCRIPT) as string) : SCRIPT;
  } catch {
    // The browser refused the policy. The app still works, only not offline.
    return SCRIPT;
  }
}
