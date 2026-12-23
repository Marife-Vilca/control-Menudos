import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppInstalarComponent } from './shared/components/app-instalar.component';

@Component({
  imports: [RouterOutlet, AppInstalarComponent],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {}
