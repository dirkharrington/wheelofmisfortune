import {
  type ApplicationConfig,
  isDevMode,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { serviceWorkerScript } from './platform/service-worker-script';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Offline support (ngsw-config.json). Off in development and tests.
    // SwRegistrationOptions is abstract, so Angular's documented API takes a plain object here.
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
    provideServiceWorker(serviceWorkerScript(window), {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
