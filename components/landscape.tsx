export function Landscape() {
  return (
    <svg
      className="landscape"
      viewBox="0 0 600 230"
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden
    >
      <defs>
        <linearGradient id="mist">
          <stop stopColor="#ecf1e7" />
          <stop offset="1" stopColor="#f4ebd8" />
        </linearGradient>
        <linearGradient id="fade">
          <stop stopColor="#ecf1e7" />
          <stop offset="0.5" stopColor="#ecf1e7" stopOpacity="0" />
        </linearGradient>
        <filter id="grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".66"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
        <path
          id="pine"
          d="M0 0l-4 14 2-1-6 10 4-2-7 12 5-2-8 13 6-2-9 12 15-3v11h4V51l14 3-9-13 6 3-8-14 5 3-7-13 4 3-6-10 2 1z"
        />
      </defs>
      <path fill="url(#mist)" d="M0 0h600v230H0z" />
      <circle cx="412" cy="85" r="52" fill="#efb17f" />
      <path
        fill="#d4dcca"
        d="M0 161Q75 86 135 113T238 119L300 84Q312 76 331 91L375 114Q391 121 427 102L495 72L517 80L593 40L612 54V230H0Z"
      />
      <path
        fill="#9ebba7"
        d="M0 195L150 136Q193 109 268 141T388 134L434 117L500 126Q555 93 600 78V230H0Z"
      />
      <path
        fill="#719986"
        d="M0 206Q125 121 256 172Q338 194 414 154T520 130L600 102V230H0Z"
      />
      <path fill="#426f61" d="M236 235Q316 164 413 171T600 129V230Z" />
      <path fill="#205348" d="M374 230Q430 190 489 188T600 153V230Z" />
      <path
        fill="#f2e7ca"
        d="M256 230Q272 213 339 203T362 188Q333 176 414 163Q359 176 382 184Q431 203 367 211T305 230Z"
      />
      <g fill="#29594d">
        {[462, 490, 504, 523, 541, 564, 580, 598].map((x, i) => (
          <use
            key={x}
            href="#pine"
            transform={
              "translate(" +
              x +
              " " +
              (150 - i * 7) +
              ") scale(" +
              (0.78 + i * 0.12) +
              ")"
            }
          />
        ))}
      </g>
      <g fill="#153f38">
        <use href="#pine" transform="translate(572 92) scale(2.6)" />
        <use href="#pine" transform="translate(531 139) scale(1.7)" />
        <use href="#pine" transform="translate(481 170) scale(1.2)" />
      </g>
      <path
        d="M284 55q8-1 12 6 3-8 12-9m-64 17q6-1 9 4 2-5 8-7m72-30q5 0 9 4 3-5 8-6"
        fill="none"
        stroke="#375949"
        strokeLinecap="round"
        strokeWidth="2"
      />
      <path filter="url(#grain)" opacity=".18" d="M0 0h600v230H0z" />
      <path fill="url(#fade)" d="M0 0h600v230H0z" />
    </svg>
  );
}
