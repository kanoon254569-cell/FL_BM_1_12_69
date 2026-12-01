import { HttpContextToken, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { LoadingService } from './loading.service';

export const SKIP_API_LOADING = new HttpContextToken<boolean>(() => false);

@Injectable()
export class ApiLoadingInterceptor implements HttpInterceptor {
  constructor(private loadingService: LoadingService) {}

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    const apiPrefix = `${environment.baseAPIURL}/api/v1/`;
    if (!request.url.startsWith(apiPrefix) || request.context.get(SKIP_API_LOADING)) {
      return next.handle(request);
    }

    const releaseLoading = this.loadingService.beginRequest();
    return next.handle(request).pipe(finalize(releaseLoading));
  }
}
