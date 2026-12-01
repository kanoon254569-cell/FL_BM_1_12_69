import { HttpClient, HttpContext, HttpHandler, HttpRequest, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { environment } from '../../environments/environment';
import { CrudService } from './crud.service';
import { ApiLoadingInterceptor, SKIP_API_LOADING } from './api-loading.interceptor';
import { LoadingService } from './loading.service';

describe('ApiLoadingInterceptor', () => {
  let interceptor: ApiLoadingInterceptor;
  let loadingService: LoadingService;
  let beginRequest: ReturnType<typeof vi.fn>;
  let releaseLoading: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    releaseLoading = vi.fn();
    beginRequest = vi.fn(() => releaseLoading);
    loadingService = { beginRequest } as unknown as LoadingService;
    interceptor = new ApiLoadingInterceptor(loadingService);
  });

  it('shows and releases Loading for API requests', () => {
    const request = new HttpRequest('GET', `${environment.baseAPIURL}/api/v1/jobs`);
    const next = {
      handle: vi.fn().mockReturnValue(of(new HttpResponse({ status: 200 }))),
    } as HttpHandler;

    interceptor.intercept(request, next).subscribe();

    expect(beginRequest).toHaveBeenCalledTimes(1);
    expect(releaseLoading).toHaveBeenCalledTimes(1);
  });

  it('releases Loading when an API request fails', () => {
    const request = new HttpRequest('PATCH', `${environment.baseAPIURL}/api/v1/jobs/1`, {});
    const next = {
      handle: vi.fn().mockReturnValue(throwError(() => new Error('request failed'))),
    } as HttpHandler;

    interceptor.intercept(request, next).subscribe({ error: () => {} });

    expect(beginRequest).toHaveBeenCalledTimes(1);
    expect(releaseLoading).toHaveBeenCalledTimes(1);
  });

  it('does not show Loading for explicitly skipped or non-API requests', () => {
    const skippedApiRequest = new HttpRequest(
      'PATCH',
      `${environment.baseAPIURL}/api/v1/job/1/inbound/put-away`,
      null,
      { context: new HttpContext().set(SKIP_API_LOADING, true) },
    );
    const assetRequest = new HttpRequest('GET', '/assets/store.json');
    const next = {
      handle: vi.fn().mockReturnValue(of(new HttpResponse({ status: 200 }))),
    } as HttpHandler;

    interceptor.intercept(skippedApiRequest, next).subscribe();
    interceptor.intercept(assetRequest, next).subscribe();

    expect(beginRequest).not.toHaveBeenCalled();
    expect(releaseLoading).not.toHaveBeenCalled();
  });
});

describe('Inbound put-away Loading exception', () => {
  it('keeps Loading enabled for Inbound Get', () => {
    const patch = vi.fn().mockReturnValue(of(new HttpResponse({ status: 200 })));
    const crudService = new CrudService({ patch } as unknown as HttpClient);

    crudService.updateInboundPalletGet(1, {});

    const requestOptions = patch.mock.calls[0][2] as { context: HttpContext };
    expect(requestOptions.context.get(SKIP_API_LOADING)).toBe(false);
  });

  it('marks Inbound put-away to skip the global overlay', () => {
    const patch = vi.fn().mockReturnValue(of(new HttpResponse({ status: 200 })));
    const crudService = new CrudService({ patch } as unknown as HttpClient);

    crudService.updateInboundPalletPutAway(1, {});

    const requestOptions = patch.mock.calls[0][2] as { context: HttpContext };
    expect(requestOptions.context.get(SKIP_API_LOADING)).toBe(true);
  });
});

describe('LoadingService request tracking', () => {
  let service: LoadingService;
  let closeDialog: ReturnType<typeof vi.fn>;
  let openDialog: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    closeDialog = vi.fn();
    openDialog = vi.fn().mockReturnValue({ close: closeDialog });
    TestBed.configureTestingModule({
      providers: [
        LoadingService,
        { provide: MatDialog, useValue: { open: openDialog } },
      ],
    });
    service = TestBed.inject(LoadingService);
  });

  it('keeps the blocking dialog open until every overlapping request finishes', () => {
    const releaseFirst = service.beginRequest();
    const releaseSecond = service.beginRequest();

    expect(openDialog).toHaveBeenCalledTimes(1);
    expect(service.isShowing).toBe(true);

    releaseFirst();
    expect(closeDialog).not.toHaveBeenCalled();

    releaseSecond();
    expect(closeDialog).toHaveBeenCalledTimes(1);
    expect(service.isShowing).toBe(false);

    releaseSecond();
    expect(closeDialog).toHaveBeenCalledTimes(1);
  });

  it('keeps a request dialog open when a manual loading operation ends first', () => {
    service.show('กำลังบันทึก...');
    const releaseRequest = service.beginRequest();

    service.hide();

    expect(closeDialog).not.toHaveBeenCalled();
    expect(service.isShowing).toBe(true);

    releaseRequest();

    expect(closeDialog).toHaveBeenCalledTimes(1);
    expect(service.isShowing).toBe(false);
  });
});
