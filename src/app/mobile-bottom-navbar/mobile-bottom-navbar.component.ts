import { Component, Input } from '@angular/core';
import { SharedModule } from '../shared/shared.module';

@Component({
  selector: 'app-mobile-bottom-navbar',
  imports: [SharedModule],
  templateUrl: './mobile-bottom-navbar.component.html',
  styleUrl: './mobile-bottom-navbar.component.scss'
})
export class MobileBottomNavbarComponent {
  whatsappNumber = '+916239771006';

  @Input() showReportButton = false;

  onWhatsAppClick(): void {
    const message = encodeURIComponent('Hi! I need help with trademark registration.');
    window.open(`https://wa.me/${this.whatsappNumber.replace(/\+/g, '')}?text=${message}`, '_blank');
  }

  onEmailClick(): void {
    window.location.href = 'mailto:support@trademarx.in?subject=Trademark Inquiry';
  }

  onConsultationClick(): void {
    const message = encodeURIComponent('Hi! I would like a free consultation.');
    window.open(
      `https://wa.me/${this.whatsappNumber.replace(/\+/g, '')}?text=${message}`,
      '_blank'
    );
  }

}
