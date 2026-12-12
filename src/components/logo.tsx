import logo from "@/assets/cestou-logo.png.asset.json";
import { cn } from "@/lib/utils";

export function Logo({ className, priority = false }: { className?: string; priority?: boolean }) {
  return (
    <img
      src={logo.url}
      alt="Cestou"
      width={320}
      height={320}
      {...(priority ? { fetchPriority: "high" as const } : {})}
      className={cn("size-10 rounded-xl", className)}
    />
  );
}
