import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

export interface PortalUser {
  id: number;
  name: string;
  email: string;
  // 'user' | 'auditor_qa' | 'admin' — see main.go's requireRole. Absent on
  // tokens/responses issued before this field existed, hence optional
  // rather than defaulted here; SessionStore.canManageCertifications
  // treats a missing role the same as 'user' (least privilege).
  role?: string;
}

interface LoginResponse {
  message: string;
  token: string;
  user: PortalUser;
}

interface MeResponse {
  user: PortalUser;
}

/**
 * Thin HTTP wrapper around the Go backend's auth endpoints. Kept separate
 * from SessionStore so the store only deals in state, not HTTP mechanics.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  register(name: string, email: string, password: string): Promise<PortalUser> {
    return firstValueFrom(
      this.http.post<PortalUser>(`${environment.apiUrl}/api/register`, { name, email, password }),
    );
  }

  login(email: string, password: string): Promise<LoginResponse> {
    return firstValueFrom(
      this.http.post<LoginResponse>(`${environment.apiUrl}/api/login`, { email, password }),
    );
  }

  me(): Promise<PortalUser> {
    return firstValueFrom(this.http.get<MeResponse>(`${environment.apiUrl}/api/me`)).then((res) => res.user);
  }
}
