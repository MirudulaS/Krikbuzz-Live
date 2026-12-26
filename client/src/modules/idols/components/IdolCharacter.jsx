// Original, friendly cricket-character illustration. No real-player likeness is used.
// Animation is driven by the backend event type through data-animation and CSS only.

const TEAM_PALETTES = [
  {
    jersey: "#1c453d",
    jerseyDark: "#102b27",
    accent: "#d97757",
    trim: "#d7e6df",
    cap: "#102b27",
  },
  {
    jersey: "#28445f",
    jerseyDark: "#16293a",
    accent: "#bed6ca",
    trim: "#fbede7",
    cap: "#16293a",
  },
  {
    jersey: "#2f6e60",
    jerseyDark: "#1a4038",
    accent: "#f0c48a",
    trim: "#eef1ee",
    cap: "#1a4038",
  },
];

const ROLE_ALIASES = {
  batter: "Batter",
  bowler: "Bowler",
  "all-rounder": "All-rounder",
  allrounder: "All-rounder",
  wicketkeeper: "Wicketkeeper",
  "wicket-keeper": "Wicketkeeper",
};

export function normalizeCharacterRole(role) {
  return ROLE_ALIASES[String(role ?? "").trim().toLowerCase()] ?? "Batter";
}

function paletteFor(team) {
  const text = String(team || "");
  if (/mumbai|maverick/i.test(text)) return TEAM_PALETTES[1];
  if (/chennai|challenger/i.test(text)) return TEAM_PALETTES[0];
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash + text.charCodeAt(i) * (i + 1)) % 997;
  return TEAM_PALETTES[hash % TEAM_PALETTES.length];
}

export const CHARACTER_ANIMATION_DURATIONS = {
  enters_batting: 1700,
  starts_bowling: 1600,
  four: 1400,
  six: 1900,
  fifty: 2100,
  hundred: 2800,
  dismissed: 1700,
  bowler_wicket: 1800,
  match_completed: 2200,
  wave: 950,
  select: 900,
  goodbye: 650,
};

export default function IdolCharacter({
  name = "Cricket idol",
  team = "",
  role = "Batter",
  animation = null,
  size = "md",
  className = "",
  decorative = false,
}) {
  const normalizedRole = normalizeCharacterRole(role);
  const palette = paletteFor(team);
  const hasBat = normalizedRole === "Batter" || normalizedRole === "All-rounder";
  const hasBall = normalizedRole === "Bowler" || normalizedRole === "All-rounder";
  const isKeeper = normalizedRole === "Wicketkeeper";
  const style = {
    "--idol-jersey": palette.jersey,
    "--idol-jersey-dark": palette.jerseyDark,
    "--idol-accent": palette.accent,
    "--idol-trim": palette.trim,
    "--idol-cap": palette.cap,
  };
  const svgProps = decorative
    ? { "aria-hidden": "true" }
    : { role: "img", "aria-label": `${name}, ${normalizedRole} cricket character` };

  return (
    <svg
      className={`idol-character idol-character--${size}${className ? ` ${className}` : ""}`}
      data-animation={animation || undefined}
      data-role={normalizedRole}
      viewBox="0 0 132 152"
      style={style}
      {...svgProps}
    >
      <ellipse className="idol-character__shadow" cx="66" cy="143" rx="35" ry="6" />

      <g className="idol-character__character">
        <g className="idol-character__legs">
          <rect x="47" y="108" width="15" height="27" rx="7" className="idol-character__trousers" />
          <rect x="70" y="108" width="15" height="27" rx="7" className="idol-character__trousers" />
          {isKeeper ? (
            <>
              <rect x="45" y="112" width="19" height="21" rx="6" className="idol-character__pads" />
              <rect x="68" y="112" width="19" height="21" rx="6" className="idol-character__pads" />
            </>
          ) : null}
          <rect x="42" y="132" width="23" height="10" rx="5" className="idol-character__shoe" />
          <rect x="67" y="132" width="23" height="10" rx="5" className="idol-character__shoe" />
        </g>

        <g className="idol-character__body">
          <path
            className="idol-character__arm idol-character__arm--wave"
            d="M46 82 Q31 90 30 107"
            pathLength="1"
          />
          <circle className="idol-character__hand" cx="30" cy="109" r="6.5" />

          <path
            className="idol-character__jersey"
            d="M43 74 Q66 64 89 74 L94 112 Q66 120 38 112 Z"
          />
          <path className="idol-character__jersey-dark" d="M43 74 Q66 64 89 74 L87 82 Q66 74 46 82 Z" />
          <path className="idol-character__jersey-stripe" d="M53 83 L55 115 M79 83 L77 115" />
          <circle className="idol-character__crest" cx="66" cy="96" r="7" />
          <path className="idol-character__crest-star" d="M66 91 L68 95 L72 95.5 L69 98.5 L70 102 L66 100 L62 102 L63 98.5 L60 95.5 L64 95 Z" />

          <g className="idol-character__head">
            <circle className="idol-character__ear" cx="44" cy="50" r="5.5" />
            <circle className="idol-character__ear" cx="88" cy="50" r="5.5" />
            <ellipse className="idol-character__skin" cx="66" cy="51" rx="22" ry="23" />
            <path className="idol-character__hair" d="M45 42 Q66 16 87 42 Q66 34 45 42 Z" />
            <path className="idol-character__cap" d="M45 38 Q66 17 87 38 Q88 44 86 46 Q66 36 46 46 Q44 43 45 38 Z" />
            <path className="idol-character__cap-brim" d="M84 40 Q101 40 104 47 Q91 48 83 45 Z" />
            <path className="idol-character__brow" d="M54 44 Q59 42 63 44 M69 44 Q74 42 78 44" />
            <g className="idol-character__eyes">
              <ellipse className="idol-character__eye" cx="58" cy="51" rx="2.6" ry="3.4" />
              <ellipse className="idol-character__eye" cx="74" cy="51" rx="2.6" ry="3.4" />
            </g>
            <path className="idol-character__mouth idol-character__mouth--happy" d="M59 60 Q66 67 73 60" />
            <path className="idol-character__mouth idol-character__mouth--sad" d="M60 65 Q66 60 72 65" />
            <circle className="idol-character__cheek" cx="51" cy="59" r="4.5" />
            <circle className="idol-character__cheek" cx="81" cy="59" r="4.5" />
          </g>

          {hasBat ? (
            <g className="idol-character__arm idol-character__arm--bat">
              <path d="M87 82 Q101 91 99 106" />
              <circle className="idol-character__hand" cx="99" cy="107" r="6.5" />
              <g className="idol-character__bat">
                <rect x="95" y="96" width="7" height="18" rx="3" className="idol-character__bat-handle" />
                <path
                  className="idol-character__bat-blade"
                  d="M93 108 Q98.5 102 104 108 L104 140 Q98.5 146 93 140 Z"
                />
              </g>
            </g>
          ) : null}

          {hasBall ? (
            <g className="idol-character__arm idol-character__arm--bowl">
              <path d="M85 85 Q101 80 108 67" />
              <circle className="idol-character__hand" cx="110" cy="65" r="6.5" />
              <g className="idol-character__ball-group">
                <circle className="idol-character__ball" cx="117" cy="54" r="8.5" />
                <path className="idol-character__ball-seam" d="M111 50 Q118 55 123 58" />
              </g>
            </g>
          ) : null}

          {isKeeper ? (
            <g className="idol-character__gloves">
              <circle cx="30" cy="109" r="9" />
              <circle cx="101" cy="105" r="9" />
              <path d="M24 105 L22 100 M29 103 L28 98 M96 101 L95 96 M102 101 L103 96" />
            </g>
          ) : null}
        </g>

        <g className="idol-character__crown">
          <path d="M48 22 L55 31 L66 15 L77 31 L84 22 L81 39 L51 39 Z" />
          <circle cx="55" cy="31" r="2" />
          <circle cx="66" cy="16" r="2" />
          <circle cx="77" cy="31" r="2" />
        </g>

        <g className="idol-character__sparkles">
          <path d="M20 36 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" />
          <path d="M110 28 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6z" />
          <circle cx="108" cy="98" r="2.4" />
        </g>
      </g>
    </svg>
  );
}
