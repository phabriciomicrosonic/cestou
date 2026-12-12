import { Camera, Loader2 } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Button, type ButtonProps } from "@/components/ui/button";
import { fileToDataUrl } from "@/lib/image";

interface PhotoButtonProps extends Omit<ButtonProps, "onClick" | "children"> {
  /** Recebe a foto já reduzida; o botão fica ocupado até a promessa terminar. */
  onPhoto: (dataUrl: string) => Promise<void>;
  label: string;
  children?: ReactNode;
}

export function PhotoButton({ onPhoto, label, children, disabled, ...props }: PhotoButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        aria-label={label}
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          setBusy(true);
          try {
            await onPhoto(await fileToDataUrl(file));
          } catch (error) {
            console.error(error);
            toast.error("Não foi possível ler a foto. Tente novamente.");
          } finally {
            setBusy(false);
          }
        }}
      />
      <Button
        type="button"
        aria-label={label}
        disabled={disabled || busy}
        onClick={() => inputRef.current?.click()}
        {...props}
      >
        {busy ? <Loader2 className="animate-spin" /> : <Camera />}
        {children}
      </Button>
    </>
  );
}
