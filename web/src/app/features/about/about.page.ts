import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Page « À propos et confidentialité » : qui fait Mixin, d'où viennent les chiffres, ce que la démo garde. */
@Component({
  selector: 'app-about-page',
  imports: [RouterLink],
  templateUrl: './about.page.html',
  styleUrl: './about.page.scss',
})
export class AboutPage {}
