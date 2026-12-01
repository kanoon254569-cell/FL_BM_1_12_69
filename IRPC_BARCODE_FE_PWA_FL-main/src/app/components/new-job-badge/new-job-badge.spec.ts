import { NavigationEnd, Router } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
import { NewJobAlert, NewJobAlertService } from '../../service/new-job-alert.service';
import { NewJobBadge } from './new-job-badge';

describe('NewJobBadge', () => {
  let newJobEvents: Subject<NewJobAlert>;
  let routeEvents: Subject<unknown>;
  let component: NewJobBadge;

  beforeEach(() => {
    vi.useFakeTimers();
    newJobEvents = new Subject<NewJobAlert>();
    routeEvents = new Subject<unknown>();
    const alertService = {
      newJob$: newJobEvents.asObservable(),
      unseenJobs$: new BehaviorSubject<NewJobAlert[]>([]).asObservable(),
      dismissAll: vi.fn(),
    } as unknown as NewJobAlertService;
    const router = {
      url: '/',
      events: routeEvents.asObservable(),
    } as unknown as Router;

    component = new NewJobBadge(router, alertService);
  });

  afterEach(() => {
    component.ngOnDestroy();
    vi.useRealTimers();
  });

  it('does not show on login, then shows for ten seconds after navigating to the app', () => {
    newJobEvents.next({ id: 1 } as NewJobAlert);
    expect(component.isAlarmVisible()).toBe(false);

    routeEvents.next(new NavigationEnd(1, '/', '/job-accept'));
    expect(component.isAlarmVisible()).toBe(true);

    vi.advanceTimersByTime(9999);
    expect(component.isAlarmVisible()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(component.isAlarmVisible()).toBe(false);
  });

  it('shows the alarm on the system menu when a job arrives', () => {
    const router = {
      url: '/system-menu',
      events: routeEvents.asObservable(),
    } as unknown as Router;
    const alertService = {
      newJob$: newJobEvents.asObservable(),
      unseenJobs$: new BehaviorSubject<NewJobAlert[]>([]).asObservable(),
      dismissAll: vi.fn(),
    } as unknown as NewJobAlertService;
    component.ngOnDestroy();
    component = new NewJobBadge(router, alertService);

    newJobEvents.next({ id: 2 } as NewJobAlert);
    expect(component.isAlarmVisible()).toBe(true);
    vi.advanceTimersByTime(10000);
    expect(component.isAlarmVisible()).toBe(false);
  });
});
