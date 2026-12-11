import { inject } from '@angular/core';
import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { throwError, Observable } from 'rxjs';
import { catchError, retry } from 'rxjs/operators';
import { Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { FILE_TOO_LARGE_MESSAGE } from '../services/error-handling.service';
import { TokenStorageService } from '../services/token-storage.service';
import { NotificationService } from '../services/notification.service';
import { isOurApiRequest } from './api-request';

export const errorInterceptor: HttpInterceptorFn = (request, next) => {
  const router = inject(Router);
  const snackBar = inject(MatSnackBar);
  const tokenStorage = inject(TokenStorageService);
  const notifications = inject(NotificationService);

  // Endpoints reachable without a session. A 401 from one of these is a credential failure, so the
  // session-expired handling must not run.
  const PUBLIC_AUTH_PATHS = [
    '/api/auth/login',
    '/api/auth/signup',
    '/api/auth/forgot-password',
    '/api/auth/verify-reset-token',
    '/api/auth/reset-password',
    '/api/auth/verify-email',
    '/api/auth/resend-verification',
  ];
  const isPublicAuthRequest = PUBLIC_AUTH_PATHS.some((path) => request.url.includes(path));

  // Someone else's service is not ours to retry, redirect on, or report in our own snackbars.
  // The retry doubled third-party traffic against the OpenStreetMap usage policy, and a failure
  // there surfaced as "You do not have permission to perform this action".
  if (!isOurApiRequest(request.url)) {
    return next(request);
  }

  const getServerErrorMessage = (error: HttpErrorResponse): string => {
    // The backend's ErrorResponse carries its message in `errors`, and nothing here read that
    // field, so every handled backend error fell through to the generic message for its status
    // code and the specific reason never reached the user (GH-204).
    const errors: unknown = error.error?.errors;
    if (Array.isArray(errors) && errors.length > 0 && typeof errors[0] === 'string') {
      return errors[0];
    }

    // Try to extract error message from different response formats
    if (error.error?.message) {
      return error.error.message;
    }

    if (error.error?.error) {
      return typeof error.error.error === 'string'
        ? error.error.error
        : JSON.stringify(error.error.error);
    }

    // Default messages based on status code
    switch (error.status) {
      case 0:
        return 'Unable to connect to server. Please check your internet connection.';
      case 400:
        return 'Invalid request. Please check your input.';
      case 401:
        return 'Your session has expired. Please log in again.';
      case 403:
        return 'You do not have permission to perform this action.';
      case 404:
        return 'The requested resource was not found.';
      case 409:
        return 'This operation conflicts with existing data.';
      case 413:
        return FILE_TOO_LARGE_MESSAGE;
      case 422:
        return 'Unable to process your request. Please check your input.';
      case 500:
        return 'A server error occurred. Please try again later.';
      case 502:
      case 503:
      case 504:
        return 'The server is temporarily unavailable. Please try again later.';
      default:
        return `An unexpected error occurred (${error.status})`;
    }
  };

  const handleSpecificErrors = (error: HttpErrorResponse): void => {
    switch (error.status) {
      case 401:
        // A 401 from a public auth endpoint means the credentials were wrong, not that a session
        // expired. Treating it as an expiry cleared storage, showed "Your session has expired" and
        // bounced the user to /login?returnUrl=/login on top of the login page's own message.
        if (isPublicAuthRequest) {
          break;
        }
        // Unauthorized - redirect to login. Notifications stop with the session: left running,
        // they kept polling from the login page with no token (#593).
        notifications.stopNotifications();
        localStorage.removeItem('currentUser');
        tokenStorage.removeToken();
        router.navigate(['/login'], {
          queryParams: { returnUrl: router.url },
        });
        break;

      case 403:
        // Deliberately does not navigate. Route-level authorization is already enforced by
        // AdminGuard, PlatformAdminGuard and StudentGuard, which redirect somewhere sensible, so
        // a 403 reaching here is a refused action rather than a forbidden page. Navigating tore
        // the user off the page mid-edit, and since this runs before the X-Silent-Error check a
        // background poll could evict them with no message at all. There was no /unauthorized
        // route either, so the wildcard dropped them on the public landing page (GH-150).
        //
        // Caveat: the backend also returns 403 for a required password change and an unverified
        // email, which are remediable states with their own routes. ErrorResponse carries no
        // machine-readable code, so this cannot tell them apart. Routing those needs a backend
        // discriminator and is out of scope here.
        console.warn('Forbidden:', error.url);
        break;

      case 404:
        // Not found - could redirect to 404 page
        if (error.url?.includes('/api/')) {
          // API not found - show error message
          console.error('API endpoint not found:', error.url);
        }
        break;

      case 0:
        // Network error - offline
        console.error('Network error - application is offline');
        break;

      default:
        // Log other errors
        console.error('HTTP Error:', error);
        break;
    }
  };

  const showError = (message: string): void => {
    snackBar.open(message, 'Close', {
      duration: 5000,
      horizontalPosition: 'right',
      verticalPosition: 'top',
      panelClass: ['error-snackbar'],
      politeness: 'assertive',
    });
  };

  return next(request).pipe(
    // Retry failed GET requests once, but only for server errors (5xx) and network errors
    retry({
      count: request.method === 'GET' ? 1 : 0,
      delay: (error: HttpErrorResponse) => {
        // Only retry on 5xx or network errors (status 0), not on 4xx client errors
        if (error.status === 0 || error.status >= 500) {
          return new Observable((subscriber) => {
            // The retry stream carries no value; T is whatever the caller's response type is, and
            // `undefined` is the marker the operator ignores.
            setTimeout(() => subscriber.next(undefined as never), 1000);
          });
        }
        throw error;
      },
    }),
    catchError((error: HttpErrorResponse) => {
      let errorMessage = 'An error occurred';

      if (error.error instanceof ErrorEvent) {
        // Client-side error
        errorMessage = `Error: ${error.error.message}`;
      } else {
        // Server-side error
        errorMessage = getServerErrorMessage(error);
      }

      // Handle specific error codes
      handleSpecificErrors(error);

      // Display error message to user (except for silent errors). A rejected sign-in is reported
      // by the login page itself, so the interceptor stays quiet and the user sees one message.
      const credentialFailure = isPublicAuthRequest && error.status === 401;
      if (!request.headers.has('X-Silent-Error') && !credentialFailure) {
        showError(errorMessage);
      }

      return throwError(() => error);
    })
  );
};
