import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { betterLocalAddress } from './app/core/local-address';

const better = betterLocalAddress(location.href);
if (better === null) {
  bootstrapApplication(App, appConfig).catch((err) => console.error(err));
} else {
  location.replace(better);
}
