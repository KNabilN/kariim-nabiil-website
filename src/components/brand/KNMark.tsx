import { cn } from "@/lib/utils";
import karimMark from "@/assets/brand/karim-mark.png";

interface KNMarkProps {
  className?: string;
  size?: "sm" | "md" | "lg";
}

const sizes = {
  sm: "h-8 w-8",
  md: "h-10 w-10",
  lg: "h-14 w-14",
};

/** Brand mark — Karim portrait avatar. */
export function KNMark({ className, size = "md" }: KNMarkProps) {
  return (
    <img
      src={karimMark}
      alt=""
      aria-hidden
      className={cn("inline-block object-contain", sizes[size], className)}
      draggable={false}
    />
  );
}
