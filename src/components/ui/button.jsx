import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[13px] border-[3px] border-ink bg-panel text-sm font-extrabold text-ink shadow-[4px_5px_0_var(--soft)] transition-[translate,box-shadow,background-color,color] duration-150 focus-visible:outline-none focus-visible:ring-0 disabled:pointer-events-none disabled:opacity-45 active:translate-y-[2px] active:shadow-[2px_3px_0_var(--soft)]",
  {
    variants: {
      variant: {
        default: "",
        secondary: "bg-panel-soft",
        accent: "border-ink bg-acc text-ink",
        ghost:
          "border-transparent bg-transparent shadow-none hover:bg-ink/[0.06] active:translate-y-0 active:shadow-none",
      },
      size: {
        default: "h-11 px-5",
        sm: "h-9 px-3.5 text-xs",
        icon: "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

const Button = React.forwardRef(function Button(
  { className, variant, size, asChild = false, ...props },
  ref
) {
  const Comp = asChild ? Slot : "button";
  return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
});

Button.displayName = "Button";

export { Button, buttonVariants };