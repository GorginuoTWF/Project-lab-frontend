import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';

import { routes } from './app.routes';
import { authInterceptor } from './core/auth.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    // enable the HttpClient for the whole application using the new
    // `provideHttpClient` helper from Angular 21. authInterceptor attaches
    // the bearer token and handles 401s globally.
    provideHttpClient(withInterceptors([authInterceptor]))
  ]
};
