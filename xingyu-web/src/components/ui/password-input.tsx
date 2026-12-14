import { forwardRef, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

export type PasswordInputProps = InputHTMLAttributes<HTMLInputElement>;

/**
 * Password field with a show/hide toggle.
 * Migrated because the login form actually needs it; no other input variants were copied.
 */
export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, ...props }, ref) => {
    const [visible, setVisible] = useState(false);

    return (
      <div className="relative">
        <input
          ref={ref}
          type={visible ? "text" : "password"}
          className={cn(
            "flex h-11 w-full rounded-control border border-input bg-background px-3.5 py-2 pr-12 text-foreground shadow-sm",
            /*
             * `text-base` on phones, not `text-sm`: iOS Safari zooms the whole
             * page when a focused field is under 16px, and a password field is
             * the one place a reader cannot avoid focusing.
             */
            "text-base md:text-sm",
            "placeholder:text-muted-foreground",
            "transition-colors focus-visible:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            "disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "隐藏密码" : "显示密码"}
          className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-control text-muted-foreground transition-colors hover:bg-surface-sunken hover:text-foreground focus-ring"
        >
          {visible ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
        </button>
      </div>
    );
  },
);
PasswordInput.displayName = "PasswordInput";
