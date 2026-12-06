import { Component, OnInit, signal } from '@angular/core';
import { IconComponent } from './icon.component';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

interface AgentPublicProfile {
  id?: number; fullName?: string; companyName?: string; agentCode?: string;
  website?: string; profileStatus?: string; portfolioCount?: number;
}

@Component({
  selector: 'app-agent-public-profile',
  standalone: true,
  imports: [IconComponent, CommonModule, RouterModule],
  templateUrl: './agent-public-profile.component.html',
  styleUrl: './agent-public-profile.component.scss',
})
export class AgentPublicProfileComponent implements OnInit {
  profile = signal<AgentPublicProfile | null>(null);
  loading = signal(true);
  error = signal('');

  constructor(
    private readonly route: ActivatedRoute,
    private readonly http: HttpClient,
  ) {}

  ngOnInit(): void {
    const agentCode = this.route.snapshot.paramMap.get('agentCode');
    if (!agentCode) {
      this.error.set('Agent not found.');
      this.loading.set(false);
      return;
    }
    this.http.get<AgentPublicProfile>(`${environment.BaseApiUrl}api/agent-portal/public/${encodeURIComponent(agentCode)}`).subscribe({
      next: (data) => {
        this.profile.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load agent profile.');
        this.loading.set(false);
      },
    });
  }

  get statusClass(): string {
    const s = this.profile()?.profileStatus?.toLowerCase() ?? '';
    if (s === 'active') return 'status-active';
    if (s === 'suspended') return 'status-suspended';
    return 'status-pending';
  }
}
