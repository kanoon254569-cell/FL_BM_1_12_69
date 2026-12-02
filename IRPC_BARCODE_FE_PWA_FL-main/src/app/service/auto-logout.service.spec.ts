import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { CrudService } from './crud.service';
import { AutoLogoutService } from './auto-logout.service';

describe('AutoLogoutService', () => {
  const lastActionKey = '_LAST_JOB_ACTION_AT';
  const now = new Date('2026-12-02T07:00:00.000Z');
  let service: AutoLogoutService;
  let checkoutResponse: Subject<void>;
  let checkoutForklift: ReturnType<typeof vi.fn>;
  let navigate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    sessionStorage.clear();
    vi.stubGlobal('localStorage', { getItem: vi.fn(() => null) });
    sessionStorage.setItem('_ACCESS_TOKEN', 'token');
    checkoutResponse = new Subject<void>();
    checkoutForklift = vi.fn(() => checkoutResponse.asObservable());
    navigate = vi.fn();

    service = new AutoLogoutService(
      { navigate } as unknown as Router,
      { CheckoutForklift: checkoutForklift } as unknown as CrudService,
    );
  });

  afterEach(() => {
    service.stop();
    sessionStorage.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('starts a full idle window from the successful login time', () => {
    sessionStorage.setItem('_FORKLIFT_ID', '12');
    sessionStorage.setItem(lastActionKey, String(now.getTime() - 2 * 60 * 60 * 1000));

    service.startNewSession();

    expect(sessionStorage.getItem(lastActionKey)).toBe(String(now.getTime()));
    vi.advanceTimersByTime(60 * 60 * 1000 - 1);
    expect(checkoutForklift).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(checkoutForklift).toHaveBeenCalledTimes(1);
  });

  it('does not let a pending old-session checkout clear a new login', () => {
    sessionStorage.setItem('_FORKLIFT_ID', '12');
    sessionStorage.setItem(lastActionKey, String(now.getTime() - 60 * 60 * 1000));
    service.ensureArmed();
    expect(checkoutForklift).toHaveBeenCalledTimes(1);

    service.startNewSession();
    checkoutResponse.next();

    expect(sessionStorage.getItem('_ACCESS_TOKEN')).toBe('token');
    expect(sessionStorage.getItem(lastActionKey)).toBe(String(now.getTime()));
    expect(navigate).not.toHaveBeenCalled();
  });
});
