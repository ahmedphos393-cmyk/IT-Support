import React from 'react';

// High-resolution phosphate-mining photographs from Wikimedia Commons.
// See README.md for attribution and license details.
const PHOTOS = [
  './photos/phosphate-panorama.jpg',
  './photos/phosphate-vernal.jpg',
  './photos/phosphate-quarry.jpg',
  './photos/phosphate-oron.jpg',
  './photos/phosphate-equipment.jpg',
  './photos/phosphate-tunisia.jpg',
];

export default function SiteBackdrop() {
  return (
    <div className="site-backdrop" aria-hidden="true">
      <div className="site-backdrop__photos">
        {PHOTOS.map((src, i) => (
          <div
            key={src}
            className="site-backdrop__slide"
            style={{ backgroundImage: `url("${src}")`, animationDelay: `${-3 - i * 7}s` }}
          />
        ))}
      </div>
      <div className="site-backdrop__veil" />
    </div>
  );
}
