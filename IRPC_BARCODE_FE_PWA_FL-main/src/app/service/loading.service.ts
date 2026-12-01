import { Injectable, inject } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { LoadingDialogComponent } from '../components/loading-dialog/loading-dialog';

@Injectable({
  providedIn: 'root',
})
export class LoadingService {
  private dialog = inject(MatDialog);
  private dialogRef: MatDialogRef<LoadingDialogComponent> | null = null;
  private dialogData: { message?: string } | null = null;
  private manualLoading = false;
  private manualMessage?: string;
  private activeRequests = 0;

  show(message?: string): void {
    this.manualLoading = true;
    this.manualMessage = message;
    this.updateDialog();
  }

  get isShowing(): boolean {
    return this.manualLoading || this.activeRequests > 0;
  }

  hide(): void {
    this.manualLoading = false;
    this.manualMessage = undefined;
    this.updateDialog();
  }

  beginRequest(): () => void {
    this.activeRequests += 1;
    this.updateDialog();

    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.activeRequests = Math.max(0, this.activeRequests - 1);
      this.updateDialog();
    };
  }

  private updateDialog(): void {
    const shouldShow = this.manualLoading || this.activeRequests > 0;
    if (!shouldShow) {
      if (this.dialogRef) {
        this.dialogRef.close();
        this.dialogRef = null;
        this.dialogData = null;
      }
      return;
    }

    const message = this.manualLoading ? this.manualMessage : undefined;
    if (!this.dialogRef) {
      this.dialogData = { message };
      this.dialogRef = this.dialog.open(LoadingDialogComponent, {
        disableClose: true,
        data: this.dialogData,
        panelClass: 'custom-loading-panel',
      });
    } else if (this.dialogData) {
      this.dialogData.message = message;
    }
  }
}
