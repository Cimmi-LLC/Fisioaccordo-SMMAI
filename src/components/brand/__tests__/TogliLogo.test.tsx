import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import SinglePhotoUpload from '../SinglePhotoUpload';

// Revisione v6: col secondo e il terzo brand il logo dello studio di prima
// non si poteva togliere, solo sostituire.

describe('Togli il logo', () => {
  it('con un logo c\'è il pulsante per toglierlo', () => {
    const html = renderToStaticMarkup(<SinglePhotoUpload url="data:image/png;base64,AAAA" onChange={() => {}} removeLabel="Togli il logo" />);
    expect(html).toContain('Togli il logo');
    expect(html).toContain('data-testid="togli-immagine"');
  });

  it('senza logo il pulsante non c\'è', () => {
    const html = renderToStaticMarkup(<SinglePhotoUpload url="" onChange={() => {}} removeLabel="Togli il logo" />);
    expect(html).not.toContain('Togli il logo');
  });

  it('dove non serve (avatar) resta com\'era', () => {
    const html = renderToStaticMarkup(<SinglePhotoUpload url="data:image/png;base64,AAAA" onChange={() => {}} shape="circle" />);
    expect(html).not.toContain('togli-immagine');
  });
});
