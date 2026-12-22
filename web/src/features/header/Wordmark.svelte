<svg class="wordmark" viewBox="0 0 122 38" role="img" aria-label="[braki]">
  <g id="braki-mark" fill="currentColor" fill-opacity="var(--mark-opacity, 1)" stroke="var(--mark-edge, none)" stroke-width="var(--mark-width, 1.1)">
    <path class="solid" d="M13 4H5v30h8m96 0h8V4h-8" fill="none" stroke="var(--accent)" stroke-width="4.8" stroke-linejoin="round"/>
    <g color="var(--mark-accent, var(--accent))">
      <path class="glass" d="M3 2h10v4.5H7.5v25H13V36H3Z M119 2h-10v4.5h5.5v25H109V36h10Z"/>
      <circle cx="102" cy="6" r="3.1"/>
    </g>
    <g fill-rule="evenodd">
      <path d="M18 5h5.4v9q2.2-3 6-3c5.7 0 9.3 4.2 9.3 10.1s-3.9 10-9.3 10q-4.1 0-6-3v2.5H18zm5.3 16.1a5 5.3 0 1 0 10 0 5 5.3 0 1 0-10 0"/>
      <path d="M41 11.5h5.3v3.6q1.7-4 6.8-4v5.6c-4.6-.5-6.7 2-6.7 6.5v7.4H41z"/>
      <path d="M74.8 11.5v19.1h-5.3V28q-2.2 3.1-6.1 3.1c-5.6 0-9.4-4.3-9.4-10s3.8-10.1 9.4-10.1q4 0 6.1 3.1v-2.6zm-5.2 9.6a5.1 5.3 0 1 0-10.2 0 5.1 5.3 0 1 0 10.2 0"/>
      <path d="M78.3 5h5.4v14.5l7-8h6.7l-7.6 8 8.1 11.1h-6.6l-5.2-7.3-2.4 2.5v4.8h-5.4zm21 6.5h5.4v19.1h-5.4z"/>
    </g>
  </g>
  <g class="glow">
    <use href="#braki-mark"/>
  </g>
</svg>

<style>
  .glow { display: none }
  /* The glow's SVG use instance inherits the same bracket shape. */
  .solid { display: var(--solid-brackets, inline) }
  .glass { display: var(--glass-brackets, none) }
  :global([data-style=blackglass]) .wordmark {
    overflow: visible;
    --solid-brackets: none;
    --glass-brackets: inline;
    --mark-opacity: .24;
    --mark-edge: currentColor;
  }
  .wordmark:global(.glassLit) .glow {
    display: inline;
    --mark-opacity: .04;
    --mark-width: 1.65;
    --mark-accent: color-mix(in srgb, var(--highlight), var(--ink) 50%);
    opacity: var(--glass-power);
    filter: drop-shadow(0 0 1.5px rgb(var(--shine))) drop-shadow(0 0 4px rgb(var(--shine)))
      drop-shadow(0 0 10px rgb(var(--shine) / .85)) brightness(max(1, var(--glass-power)));
  }
  .glow use {
    mask-image: radial-gradient(ellipse 106px 136px at var(--glass-at), black 16%, #0008 46%, transparent);
    mask-origin: view-box;
    mask-clip: view-box;
    mask-repeat: no-repeat;
  }
</style>
