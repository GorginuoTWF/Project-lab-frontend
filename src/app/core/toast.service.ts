import { Injectable, signal } from '@angular/core';
import { ToastMessage, ToastTone } from './models';

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly _toast = signal<ToastMessage | null>(null);
  readonly toast = this._toast.asReadonly();

  private handle: ReturnType<typeof setTimeout> | undefined;

  show(message: string, tone: ToastTone): void {
    this._toast.set({ message, tone });
    if (this.handle) clearTimeout(this.handle);
    this.handle = setTimeout(() => this._toast.set(null), 2600);
  }
}
