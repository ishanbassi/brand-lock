import { Component } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { GoogleFavoritesService } from './google-favorites.service';

@Component({
  selector: 'app-google-favorites-dialog',
  templateUrl: './google-favorites-dialog.component.html',
  styleUrl: './google-favorites-dialog.component.scss',
})
export class GoogleFavoritesDialogComponent {
  readonly favoritesUrl = 'https://www.google.com/preferences/favorites?q=trademarx.in';

  constructor(
    private readonly dialogRef: MatDialogRef<GoogleFavoritesDialogComponent>,
    private readonly favorites: GoogleFavoritesService,
  ) {}

  add(): void {
    this.favorites.selected();
    this.dialogRef.close('add');
  }

  close(): void { this.dialogRef.close(); }
}
