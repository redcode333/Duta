// Errors in the browser go to Sentry. The demo code in the address is left out.
import * as Sentry from "@sentry/react";

const dsn = import.meta.env.VITE_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    // No visitor details, and nothing anyone typed or said.
    dataCollection: { userInfo: false, cookies: false, httpBodies: [], urlQueryParams: false },
    beforeBreadcrumb: (crumb) => (crumb.category === "navigation" || crumb.category === "fetch" ? null : crumb),
    beforeSend(event) {
      if (event.request?.url) event.request.url = event.request.url.split("?")[0];
      return event;
    },
  });
}

export const reportError = (error: unknown) => Sentry.captureException(error);
export const reactErrors = {
  onUncaughtError: Sentry.reactErrorHandler(),
  onCaughtError: Sentry.reactErrorHandler(),
};
