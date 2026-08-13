import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SessionStore } from '../../core/session.store';
import { ToastService } from '../../core/toast.service';
import { AuthFeature, AuthMode } from '../../core/models';

@Component({
  selector: 'app-auth-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './auth.component.html',
  styleUrls: ['./auth.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthPageComponent {
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);

  readonly authMode = signal<AuthMode>('create');
  readonly isSubmitting = computed(() => this.session.currentStatus() === 'loading');
  readonly serverError = this.session.currentError;

  readonly authFeatures: readonly AuthFeature[] = [
    { title: 'Bank-Grade Security', detail: 'Enterprise-grade access controls for sensitive logistics intelligence.' },
    { title: 'Real-Time Analytics', detail: 'Operational signals and risk events stay connected across the network.' },
  ];

  authForm = { name: '', email: '', password: '', remember: false };

  toggleAuthMode(): void {
    this.authMode.update((mode) => (mode === 'create' ? 'login' : 'create'));
  }

  async enterPortal(): Promise<void> {
    const email = this.authForm.email.trim();
    const password = this.authForm.password.trim();
    const requiresName = this.authMode() === 'create';

    if (!email || !password || (requiresName && !this.authForm.name.trim())) {
      this.toast.show('Complete all required portal credentials before continuing.', 'warning');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.toast.show('Please enter a valid email address.', 'warning');
      return;
    }
    if (password.length < 6) {
      this.toast.show('Password must be at least 6 characters.', 'warning');
      return;
    }

    const succeeded = this.authMode() === 'create'
      ? await this.session.register(this.authForm.name.trim(), email, password)
      : await this.session.login(email, password);

    if (!succeeded) {
      this.toast.show(this.serverError() || 'Authentication failed.', 'warning');
      return;
    }

    this.toast.show(this.authMode() === 'create' ? 'Account created — welcome.' : 'Welcome back.', 'success');
    void this.router.navigate(['lane-builder']);
  }
}
