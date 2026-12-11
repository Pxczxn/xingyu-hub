import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/**
 * IconButton variants (用于 ReaderTools、ReadingToolbar 等布局组件)
 *
 * 与 ui/button.tsx 分离的理由：
 * - Button 是通用交互组件（带文字标签）
 * - IconButton 是布局专用（纯图标、特定尺寸、工具栏风格）
 *
 * 这个组件统一了散落在 ReaderFrame、ReadingToolbar 等文件中重复的按钮样式，
 * 遵循项目已有的 CVA 模式（与 button.tsx 一致）。
 */
export const iconButtonVariants = cva(
  "focus-ring grid shrink-0 place-items-center rounded-lg border border-border text-meta font-medium text-foreground-soft transition-colors duration-micro hover:border-accent-line hover:text-accent-strong disabled:cursor-not-allowed disabled:opacity-40",
  {
    variants: {
      size: {
        sm: "h-8 w-8",
        md: "h-9 w-9",
        lg: "h-11 w-11",
      },
      variant: {
        default: "",
        ghost: "border-transparent hover:border-border",
      },
    },
    defaultVariants: {
      size: "md",
      variant: "default",
    },
  },
);

export interface IconButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof iconButtonVariants> {}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ className, size, variant, type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(iconButtonVariants({ size, variant }), className)}
        {...props}
      />
    );
  },
);
IconButton.displayName = "IconButton";
