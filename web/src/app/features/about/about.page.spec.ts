import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AboutPage } from './about.page';

describe('AboutPage', () => {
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
});
