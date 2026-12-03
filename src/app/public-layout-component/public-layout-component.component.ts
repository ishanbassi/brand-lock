import { Component, Inject, OnDestroy, OnInit, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { GoogleFavoritesDialogComponent } from '../google-favorites/google-favorites-dialog.component';
import { GoogleFavoritesService } from '../google-favorites/google-favorites.service';
import { FooterV2Component } from '../footer-v2/footer-v2.component';
import { NavbarV2Component } from '../navbar-v2/navbar-v2.component';
import { TopHeaderComponent } from '../top-header/top-header.component';
import { RouterOutlet } from '@angular/router';
import { ResumeApplicationComponent } from '../resume-application/resume-application.component';

@Component({
  selector: 'app-public-layout-component',
  imports: [TopHeaderComponent,NavbarV2Component,FooterV2Component,RouterOutlet,ResumeApplicationComponent],
  templateUrl: './public-layout-component.component.html',
  styleUrl: './public-layout-component.component.scss'
})
export class PublicLayoutComponentComponent implements OnInit, OnDestroy {
  private timer?: ReturnType<typeof setTimeout>;

  constructor(
    @Inject(PLATFORM_ID) private readonly platformId: object,
    private readonly dialog: MatDialog,
    private readonly favorites: GoogleFavoritesService,
  ) {}

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId) && this.favorites.shouldPrompt()) {
      this.timer = setTimeout(() => {
        if (this.favorites.shouldPrompt() && !this.dialog.openDialogs.length) {
          this.openFavorites();
        }
      }, 15000);
    }
  }

  openFavorites(): void {
    if (this.timer) clearTimeout(this.timer);
    if (this.dialog.getDialogById('google-favorites')) return;
    this.dialog.open(GoogleFavoritesDialogComponent, {
      id: 'google-favorites',
      width: '540px',
      maxWidth: 'calc(100vw - 32px)',
      autoFocus: 'first-tabbable',
      ariaLabelledBy: 'google-favorites-title',
    }).afterClosed().subscribe(result => {
      if (result !== 'add') this.favorites.dismiss();
    });
  }

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
  }
}
