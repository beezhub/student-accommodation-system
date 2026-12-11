import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { AuthService } from './auth.service';
import { NotificationService } from './notification.service';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { tokenExpiryInterceptor } from '../interceptors/token-expiry.interceptor';
import { errorInterceptor } from '../interceptors/error.interceptor';
import { environment } from '../../../environments/environment';

/**
 * #599: signing out with an expired token posted /api/auth/logout, the post went through
 * tokenExpiryInterceptor, which saw the expired token still in storage and called logout()
 * again, until the browser ran out of stack.
 *
 * <p>Runs the real AuthService, token storage and interceptor chain, in the order main.ts
 * registers them. Only the Router is a stand-in.
 */
describe('AuthService logout through the interceptors', () => {
  const logoutUrl = `${environment.apiUrl}/auth/logout`;

  let service: AuthService;
  let httpMock: HttpTestingController;
  let stopNotifications: jasmine.Spy;

  function jwt(expiresInSeconds: number): string {
    const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
    return `header.${btoa(JSON.stringify({ exp }))}.signature`;
  }

  beforeEach(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('currentUser');

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(
          withInterceptors([authInterceptor, tokenExpiryInterceptor, errorInterceptor])
        ),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        {
          provide: Router,
          useValue: {
            navigate: jasmine.createSpy('navigate').and.resolveTo(true),
            url: '/dashboard',
          },
        },
      ],
    });

    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
    stopNotifications = spyOn(
      TestBed.inject(NotificationService),
      'stopNotifications'
    ).and.callThrough();
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.removeItem('token');
    localStorage.removeItem('currentUser');
  });

  it('logout_expiredToken_clearsSessionWithoutCallingBackend', () => {
    localStorage.setItem('token', jwt(-60));
    localStorage.setItem('currentUser', JSON.stringify({ id: '1' }));

    expect(() => service.logout()).not.toThrow();

    httpMock.expectNone(logoutUrl);
    expect(stopNotifications).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('currentUser')).toBeNull();
    expect(service.currentUserValue).toBeNull();
  });

  it('logout_validToken_postsLogoutSoTheTokenIsBlacklisted', () => {
    const token = jwt(3600);
    localStorage.setItem('token', token);

    service.logout();

    const req = httpMock.expectOne(logoutUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    req.flush({});
    expect(stopNotifications).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('token')).toBeNull();
  });
});
