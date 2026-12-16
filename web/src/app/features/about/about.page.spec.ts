import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LANG_STORAGE_KEY } from '../../core/language.service';
import { AboutPage } from './about.page';

describe('AboutPage', () => {
  beforeEach(() => localStorage.setItem(LANG_STORAGE_KEY, 'fr'));
  afterEach(() => localStorage.removeItem(LANG_STORAGE_KEY));

  it('dit ce que la démo garde, d’où viennent les chiffres, et renvoie aux règles de YouTube', async () => {
    TestBed.configureTestingModule({ imports: [AboutPage], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(AboutPage);
    fixture.detectChanges();
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.textContent).toContain('ne proviennent pas de YouTube');
    expect(page.textContent).toContain('aucune donnée');
    const links = [...page.querySelectorAll('a[target="_blank"]')].map((a) =>
      a.getAttribute('href'),
    );
    expect(links).toEqual([
      'https://www.youtube.com/t/terms',
      'https://policies.google.com/privacy',
    ]);
  });

  it('se lit en anglais, avec les mêmes règles de YouTube', async () => {
    localStorage.setItem(LANG_STORAGE_KEY, 'en');
    TestBed.configureTestingModule({ imports: [AboutPage], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(AboutPage);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('h1')?.textContent).toBe('About and privacy');
    expect(page.textContent).toContain('do not come from YouTube');
    expect(page.querySelectorAll('a[target="_blank"]').length).toBe(2);
  });
});
