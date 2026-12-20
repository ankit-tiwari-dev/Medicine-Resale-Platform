import markLight from "../../assets/brand/mark-light.webp";
import markDark from "../../assets/brand/mark-dark.webp";
import { useIsDarkMode } from "../../theme/ThemeContext";

const SIZES = {
  sm: { mark: "h-7", text: "text-base" },
  md: { mark: "h-9", text: "text-lg" },
  lg: { mark: "h-12", text: "text-2xl" },
};

/**
 * MedAImart brand mark + wordmark.
 *
 * tone: "auto" follows the app theme; "light" / "dark" force the version
 *       made for a light or dark background (e.g. the black auth panel).
 * label: optional small tag after the wordmark (e.g. "Admin", "Rider").
 */
export const AppLogo = ({ className = "", size = "md", tone = "auto", label, showWordmark = true }) => {
  const isDarkMode = useIsDarkMode();
  const onDark = tone === "dark" || (tone === "auto" && isDarkMode);
  const s = SIZES[size] || SIZES.md;

  return (
    <span className={`inline-flex items-center gap-2 ${tone === "dark" ? "text-white" : tone === "light" ? "text-neutral-900" : "text-foreground"} ${className}`}>
      <img
        src={onDark ? markDark : markLight}
        alt={showWordmark ? "" : "MedAImart"}
        className={`${s.mark} w-auto flex-shrink-0 select-none`}
        draggable="false"
      />
      {showWordmark && (
        <span className={`${s.text} font-black tracking-tight leading-none normal-case`}>
          Med<span className={`bg-gradient-to-r bg-clip-text text-transparent ${onDark ? "from-[#4aa8ff] to-[#3ddc97]" : "from-[#1f6fd1] to-[#1a9a6c]"}`}>AI</span>mart
        </span>
      )}
      {label && (
        <span className="ml-1 rounded-md border border-current/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest opacity-70 leading-none">
          {label}
        </span>
      )}
    </span>
  );
};
