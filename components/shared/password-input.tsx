"use client";

import { forwardRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/shared/icon";
import { cn } from "@/lib/utils";

/** A password field with a show/hide toggle inside it. */
export const PasswordInput = forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">
>(function PasswordInput({ className, ...props }, ref) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Input
        ref={ref}
        type={visible ? "text" : "password"}
        className={cn("pr-14", className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        // The icon shows the state (eye-off while hidden, eye while visible); the label says the
        // state and the action. No aria-pressed: the label already changes with the state.
        aria-label={visible ? "Password visible. Hide password" : "Password hidden. Show password"}
        className="absolute inset-y-0 right-1 my-auto flex h-11 w-11 items-center justify-center rounded-full text-muted-fg transition-colors hover:bg-parchment hover:text-ink"
      >
        <Icon name={visible ? "visibility" : "visibility_off"} size={20} />
      </button>
    </div>
  );
});
