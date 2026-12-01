import { Component, OnDestroy, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import {
  NEW_JOB_ALARM_VISIBLE_MS,
  NewJobAlert,
  NewJobAlertService,
} from '../../service/new-job-alert.service';

@Component({
  selector: 'app-new-job-badge',
  standalone: false,
  templateUrl: './new-job-badge.html',
  styleUrl: './new-job-badge.css',
})
export class NewJobBadge implements OnDestroy {
  readonly unseenJobs$: Observable<NewJobAlert[]>;
  isPanelOpen = false;
  readonly isAlarmVisible = signal(false);

  //  วันที่ปัจจุบัน โชว์ใต้หัว panel -> รูปแบบ dd/mm/yyyy เดียวกับที่หน้า job-accept ใช้แสดงผลทั้งแอป
  readonly todayDisplay: string;
  private readonly subscriptions = new Subscription();
  private isLoginPage = false;
  private alarmExpiresAt = 0;
  private alarmTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private router: Router,
    private newJobAlertService: NewJobAlertService,
  ) {
    this.unseenJobs$ = this.newJobAlertService.unseenJobs$;
    this.isLoginPage = this.isLoginRoute(this.router.url);
    this.subscriptions.add(
      this.newJobAlertService.newJob$.subscribe(() => {
        this.alarmExpiresAt = Date.now() + NEW_JOB_ALARM_VISIBLE_MS;
        this.updateAlarmVisibility();
      }),
    );
    this.subscriptions.add(
      this.router.events.subscribe((event) => {
        if (!(event instanceof NavigationEnd)) return;
        this.isLoginPage = this.isLoginRoute(event.urlAfterRedirects);
        this.updateAlarmVisibility();
      }),
    );

    const today = new Date();
    const day = String(today.getDate()).padStart(2, '0');
    const month = String(today.getMonth() + 1).padStart(2, '0');
    this.todayDisplay = `${day}/${month}/${today.getFullYear()}`;
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    if (this.alarmTimer) clearTimeout(this.alarmTimer);
  }

  togglePanel(): void {
    this.isPanelOpen = !this.isPanelOpen;
  }

  onClickClearAll(): void {
    this.newJobAlertService.dismissAll();
    this.isPanelOpen = false;
    this.hideAlarm();
  }

  private isLoginRoute(url: string): boolean {
    const path = url.split(/[?#]/, 1)[0];
    return path === '/' || path === '/login';
  }

  private updateAlarmVisibility(): void {
    if (this.alarmTimer) {
      clearTimeout(this.alarmTimer);
      this.alarmTimer = null;
    }

    const remaining = this.alarmExpiresAt - Date.now();
    if (this.isLoginPage || remaining <= 0) {
      this.isAlarmVisible.set(false);
      this.isPanelOpen = false;
      return;
    }

    this.isAlarmVisible.set(true);
    this.alarmTimer = setTimeout(() => this.hideAlarm(), remaining);
  }

  private hideAlarm(): void {
    if (this.alarmTimer) {
      clearTimeout(this.alarmTimer);
      this.alarmTimer = null;
    }
    this.alarmExpiresAt = 0;
    this.isAlarmVisible.set(false);
    this.isPanelOpen = false;
  }
}
