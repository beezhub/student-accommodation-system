import { TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { NotificationService } from './notification.service';
import { AuthService } from './auth.service';
import { TokenStorageService } from './token-storage.service';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { tokenExpiryInterceptor } from '../interceptors/token-expiry.interceptor';
import { errorInterceptor } from '../interceptors/error.interceptor';
import { environment } from '../../../environments/environment';

/**
 * #593: a tab kept calling GET /api/notifications from the login page after its session ended.
 * The first poll ran before the polling subscription was stored, so the sign-out it caused had
 * nothing to stop, and a 401 removed the token without stopping notifications at all.
 *
 * <p>Runs the real interceptor chain and token storage. AuthService is a stand-in whose logout()
 * ends the session the way the real one does: it stops notifications, then removes the token.
 */
describe('NotificationService polling after the session ends', () => {
  const POLL_MS = 30000;
  const notificationsUrl = `${environment.apiUrl}/notifications`;

  let service: NotificationService;
  let httpMock: HttpTestingController;

  function jwt(expiresInSeconds: number): string {
    const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
    return `header.${btoa(JSON.stringify({ exp }))}.signature`;
  }

  function startPolling(): void {
    (service as unknown as { startPolling(): void }).startPolling();
  }

  /** Requests to the notifications endpoint over the next few poll intervals. */
  function pollsOverNextTicks(ticks: number): number {
    let polls = 0;
    for (let i = 0; i < ticks; i++) {
      tick(POLL_MS);
      polls += httpMock.match(notificationsUrl).length;
    }
    return polls;
  }

  beforeEach(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('currentUser');
    const logout = jasmine.createSpy('logout').and.callFake(() => {
      service.stopNotifications();
      localStorage.removeItem('currentUser');
      TestBed.inject(TokenStorageService).removeToken();
    });

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(
          withInterceptors([authInterceptor, tokenExpiryInterceptor, errorInterceptor])
        ),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        { provide: AuthService, useValue: { logout } },
        {
          provide: Router,
          useValue: {
            navigate: jasmine.createSpy('navigate').and.resolveTo(true),
            url: '/dashboard',
          },
        },
      ],
    });

    service = TestBed.inject(NotificationService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    service.stopNotifications();
    localStorage.removeItem('token');
    localStorage.removeItem('currentUser');
  });

  it('startPolling_expiredToken_sendsNoRequestAfterLogout', fakeAsync(() => {
    localStorage.setItem('token', jwt(-60));

    startPolling();

    // The first poll finds the token expired, so the interceptor signs the user out instead.
    expect(httpMock.match(notificationsUrl).length).toBe(0);
    expect(localStorage.getItem('token')).toBeNull();
    expect(pollsOverNextTicks(4)).toBe(0);
    discardPeriodicTasks();
  }));

  it('poll_unauthorized_endsPolling', fakeAsync(() => {
    localStorage.setItem('token', jwt(3600));
    startPolling();

    httpMock
      .expectOne(notificationsUrl)
      .flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    expect(localStorage.getItem('token')).toBeNull();
    expect(pollsOverNextTicks(4)).toBe(0);
    discardPeriodicTasks();
  }));

  it('poll_tokenRemovedElsewhere_endsPolling', fakeAsync(() => {
    localStorage.setItem('token', jwt(3600));
    startPolling();
    httpMock
      .expectOne(notificationsUrl)
      .flush({ notifications: [], unreadCount: 0, totalCount: 0 });

    // Another tab signed out, or storage was cleared by hand.
    localStorage.removeItem('token');

    expect(pollsOverNextTicks(4)).toBe(0);
    discardPeriodicTasks();
  }));

  it('startPolling_validToken_pollsEveryInterval', fakeAsync(() => {
    localStorage.setItem('token', jwt(3600));
    startPolling();
    httpMock
      .expectOne(notificationsUrl)
      .flush({ notifications: [], unreadCount: 0, totalCount: 0 });

    expect(pollsOverNextTicks(2)).toBe(2);
    service.stopNotifications();
    discardPeriodicTasks();
  }));

  it('startPolling_afterPollingEnded_startsAgain', fakeAsync(() => {
    localStorage.setItem('token', jwt(3600));
    startPolling();
    httpMock
      .expectOne(notificationsUrl)
      .flush({ notifications: [], unreadCount: 0, totalCount: 0 });
    localStorage.removeItem('token');
    expect(pollsOverNextTicks(1)).toBe(0);

    localStorage.setItem('token', jwt(3600));
    startPolling();

    expect(httpMock.match(notificationsUrl).length).toBe(1);
    service.stopNotifications();
    discardPeriodicTasks();
  }));
});
