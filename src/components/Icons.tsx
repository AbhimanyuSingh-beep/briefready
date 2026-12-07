import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

/** Original BriefReady pictorial mark: folded brief sheet + verified check seal. */
export function BrandLogo({ size = 34, ...p }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      {...p}
    >
      <rect x="1" y="1" width="30" height="30" rx="8.5" fill="#222421" />
      <path
        d="M8.5 6.5h9.5l5 5v14a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-17a2 2 0 0 1 2-2Z"
        fill="#FAFBF8"
      />
      <path d="M18 6.5v3.5a1.5 1.5 0 0 0 1.5 1.5H23" fill="#C2CE90" />
      <rect x="11" y="13" width="6.5" height="1.8" rx="0.9" fill="#585B54" />
      <rect x="11" y="16.8" width="9.5" height="1.8" rx="0.9" fill="#7D9441" />
      <circle cx="22.5" cy="22.5" r="6" fill="#EE9664" stroke="#222421" strokeWidth="1.8" />
      <path
        d="M19.9 22.5l1.7 1.7 3.6-3.6"
        stroke="#231309"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const base = (size = 16, props: IconProps) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true as const,
  ...props,
});

export function IconSearch({ size, ...p }: IconProps) {
  return (
    <svg {...base(size, p)}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function IconPlus({ size, ...p }: IconProps) {
  return (
    <svg {...base(size, p)}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function IconCompose({ size, ...p }: IconProps) {
  return (
    <svg {...base(size, p)}>
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M8 9h8M8 13h5" />
    </svg>
  );
}

export function IconLayers({ size, ...p }: IconProps) {
  return (
    <svg {...base(size, p)}>
      <path d="m12 3 9 4.5-9 4.5-9-4.5L12 3z" />
      <path d="m3 12 9 4.5 9-4.5" />
      <path d="m3 16.5 9 4.5 9-4.5" />
    </svg>
  );
}

export function IconFileText({ size, ...p }: IconProps) {
  return (
    <svg {...base(size, p)}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6M8 13h8M8 17h5" />
    </svg>
  );
}

export function IconChecklist({ size, ...p }: IconProps) {
  return (
    <svg {...base(size, p)}>
      <path d="m4 7 2 2 4-4M4 17l2 2 4-4M13 7h7M13 17h7" />
    </svg>
  );
}

export function IconMessage({ size, ...p }: IconProps) {
  return (
    <svg {...base(size, p)}>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

export function IconCards({ size, ...p }: IconProps) {
  return (
    <svg {...base(size, p)}>
      <rect x="3" y="4" width="18" height="7" rx="2" />
      <rect x="3" y="14" width="18" height="6" rx="2" />
    </svg>
  );
}

export function IconTable({ size, ...p }: IconProps) {
  return (
    <svg {...base(size, p)}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 10h18M9 10v10" />
    </svg>
  );
}

export function IconCopy({ size, ...p }: IconProps) {
  return (
    <svg {...base(size, p)}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function IconDownload({ size, ...p }: IconProps) {
  return (
    <svg {...base(size, p)}>
      <path d="M12 3v12M7 10l5 5 5-5M5 20h14" />
    </svg>
  );
}

export function IconReset({ size, ...p }: IconProps) {
  return (
    <svg {...base(size, p)}>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

export function IconShield({ size, ...p }: IconProps) {
  return (
    <svg {...base(size, p)}>
      <path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z" />
      <path d="m9.5 12 2 2 3.5-3.5" />
    </svg>
  );
}

export function IconArrowRight({ size, ...p }: IconProps) {
  return (
    <svg {...base(size, p)}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export function IconChevron({ size, up = false, ...p }: IconProps & { up?: boolean }) {
  return (
    <svg {...base(size, p)}>
      <path d={up ? "m18 15-6-6-6 6" : "m6 9 6 6 6-6"} />
    </svg>
  );
}

export function IconX({ size, ...p }: IconProps) {
  return (
    <svg {...base(size, p)}>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}
