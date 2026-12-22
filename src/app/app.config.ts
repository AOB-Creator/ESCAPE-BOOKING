import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { environment } from '../environments/environment';
import { HTTP_DATA_PROVIDERS } from './core/data/http-adapters';
import { LOCAL_DATA_PROVIDERS } from './core/data/local-adapters';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'enabled' })),
    // Our server when `apiUrl` is set, otherwise the in-browser demo.
    ...(environment.apiUrl ? HTTP_DATA_PROVIDERS : LOCAL_DATA_PROVIDERS),
  ],
};
