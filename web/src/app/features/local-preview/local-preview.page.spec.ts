import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { UNAVAILABLE_MESSAGES } from '../../shared/unavailable/unavailable';
import { LOCAL_PREVIEWS } from './local-preview';
import { LocalPreviewPage } from './local-preview.page';

describe('LocalPreviewPage', () => {
  it('montre la page, la vraie raison de son absence et la capture de la version locale', async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { data: { preview: 'explore' } } } },
      ],
    });
    const fixture = TestBed.createComponent(LocalPreviewPage);
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('h1')?.textContent).toBe('Explorer');
    expect(root.querySelector('[data-testid="preview-reason"]')?.textContent).toBe(
      UNAVAILABLE_MESSAGES.deezer,
    );
    const image = root.querySelector<HTMLImageElement>('[data-testid="preview-image"]')!;
    expect(image.getAttribute('src')).toBe(LOCAL_PREVIEWS.explore.image);
    expect(image.getAttribute('srcset')).toBe(`${LOCAL_PREVIEWS.explore.image} 2x`);
    expect(image.getAttribute('width')).toBe(String(LOCAL_PREVIEWS.explore.width));
    expect(image.getAttribute('height')).toBe(String(LOCAL_PREVIEWS.explore.height));
    expect(image.alt).not.toBe('');
  });
});
